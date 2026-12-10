import { env } from '../config/env.js';
import { createAppError, externalServiceError } from '../errors/AppError.js';
import * as deliveryRepo from '../repositories/delivery.repo.js';
import type { Newsletter, User } from '../types/index.js';
import { buildNewsletterEmail } from './emailTemplate.service.js';
import { ErrorSeverity, reportError } from './error.service.js';
import { filterNewsletterForUser } from './splitter.service.js';

export type EmailDeliveryRecipient = Pick<
  User,
  'id' | 'email' | 'delivery_channel' | 'subscribed_categories'
>;

export interface DeliverEmailOptions {
  force?: boolean;
}

export type EmailDeliveryOutcome =
  | 'skipped_channel'
  | 'skipped_no_email'
  | 'skipped_no_matching_categories'
  | 'skipped_duplicate'
  | 'sent'
  | 'pending'
  | 'failed';

export interface EmailDeliveryResult {
  outcome: EmailDeliveryOutcome;
}

interface SendEmailPayload {
  deliveryId: number;
  to: string;
  subject: string;
  html: string;
}

async function sendEmailViaN8n({
  deliveryId,
  to,
  subject,
  html,
}: SendEmailPayload): Promise<unknown> {
  if (!env.emailWebhook.url) {
    throw createAppError('N8N_EMAIL_WEBHOOK_URL is not configured', {
      statusCode: 500,
      code: 'CONFIG_ERROR',
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (env.emailWebhook.secret) {
    headers['x-webhook-secret'] = env.emailWebhook.secret;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(env.emailWebhook.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        delivery_id: deliveryId,
        to,
        subject,
        html,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw externalServiceError('n8n-email-webhook', `Responded with ${response.status}`, {
        status: response.status,
        body: errorBody,
      });
    }

    return await response.json().catch(() => ({ ok: true }));
  } finally {
    clearTimeout(timeout);
  }
}

export async function deliverNewsletterByEmail(
  user: EmailDeliveryRecipient,
  newsletter: Newsletter,
  { force = false }: DeliverEmailOptions = {},
): Promise<EmailDeliveryResult> {
  const preferredChannel = user.delivery_channel || 'telegram';

  if (!force && preferredChannel !== 'email' && preferredChannel !== 'both') {
    return { outcome: 'skipped_channel' };
  }

  if (!user.email) {
    return { outcome: 'skipped_no_email' };
  }

  const filteredNewsletter = filterNewsletterForUser(newsletter, user.subscribed_categories);

  if (
    !Array.isArray(filteredNewsletter.content_blocks) ||
    filteredNewsletter.content_blocks.length === 0
  ) {
    return { outcome: 'skipped_no_matching_categories' };
  }

  let record: deliveryRepo.DeliverySummary;

  if (force) {
    record = await deliveryRepo.resetDeliveryForManualSend(user.id, newsletter.id, 'email');
  } else {
    const result = await deliveryRepo.createPendingIfNotExists(user.id, newsletter.id, 'email');

    record = result.record;

    if (result.alreadyExists && record.status === 'sent') {
      return { outcome: 'skipped_duplicate' };
    }
  }

  const { subject, html } = buildNewsletterEmail(filteredNewsletter, user);
  const currentAttempt = record.attempts + 1;

  try {
    await sendEmailViaN8n({
      deliveryId: record.id,
      to: user.email,
      subject,
      html,
    });

    await deliveryRepo.markAsSent(record.id, currentAttempt);

    return { outcome: 'sent' };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown email delivery error';

    const retryResult = await deliveryRepo.scheduleRetryOrFail(
      record.id,
      record.attempts,
      errorMessage,
    );

    const isFinalFailure = retryResult.status !== 'pending';

    await reportError({
      context: isFinalFailure ? 'email_delivery.final_failed' : 'email_delivery.retry_scheduled',
      error: err,
      severity: isFinalFailure ? ErrorSeverity.ERROR : ErrorSeverity.WARN,
      notifyAdmin: isFinalFailure,
      meta: {
        user_id: user.id,
        email: user.email,
        newsletter_id: newsletter.id,
        attempt: currentAttempt,
      },
    });

    return { outcome: retryResult.status };
  }
}
