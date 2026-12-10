import { query, queryMany, queryOne } from '../db/query.js';
import { createAppError } from '../errors/AppError.js';
import type { DeliveryChannel, DeliveryRecord, SingleChannel, UserStatus } from '../types/index.js';

const RETRY_DELAYS_MINUTES = [1, 5, 15] as const;

export type DeliverySummary = Pick<
  DeliveryRecord,
  'id' | 'user_id' | 'newsletter_id' | 'channel' | 'status' | 'attempts'
>;

export interface CreateDeliveryResult {
  record: DeliverySummary;
  alreadyExists: boolean;
}

export type RetryScheduleResult =
  | { status: 'pending'; nextAttemptNumber: number; delayMinutes: number }
  | { status: 'failed'; nextAttemptNumber: number };

export interface DueRetryRow {
  id: number;
  user_id: number;
  newsletter_id: number;
  channel: SingleChannel;
  attempts: number;
  telegram_id: string;
  email: string;
  user_status: UserStatus;
  delivery_channel: DeliveryChannel;
}

export async function createPendingIfNotExists(
  userId: number,
  newsletterId: number,
  channel: SingleChannel = 'telegram',
): Promise<CreateDeliveryResult> {
  const inserted = await queryOne<DeliverySummary>(
    `INSERT INTO deliveries (user_id, newsletter_id, channel, status, attempts)
     VALUES ($1, $2, $3, 'pending', 0)
     ON CONFLICT (user_id, newsletter_id, channel) DO NOTHING
     RETURNING id, user_id, newsletter_id, channel, status, attempts`,
    [userId, newsletterId, channel],
  );

  if (inserted) {
    return { record: inserted, alreadyExists: false };
  }

  const existing = await queryOne<DeliverySummary>(
    `SELECT id, user_id, newsletter_id, channel, status, attempts
     FROM deliveries
     WHERE user_id = $1 AND newsletter_id = $2 AND channel = $3`,
    [userId, newsletterId, channel],
  );

  if (!existing) {
    throw createAppError('Delivery record not found after conflict', {
      statusCode: 500,
      code: 'DATABASE_ERROR',
      context: { userId, newsletterId, channel },
    });
  }

  return { record: existing, alreadyExists: true };
}

export async function resetDeliveryForManualSend(
  userId: number,
  newsletterId: number,
  channel: SingleChannel = 'telegram',
): Promise<DeliverySummary> {
  const record = await queryOne<DeliverySummary>(
    `INSERT INTO deliveries (user_id, newsletter_id, channel, status, attempts)
     VALUES ($1, $2, $3, 'pending', 0)
     ON CONFLICT (user_id, newsletter_id, channel)
     DO UPDATE SET
       status = 'pending',
       attempts = 0,
       next_retry_at = NULL,
       last_error = NULL
     RETURNING id, user_id, newsletter_id, channel, status, attempts`,
    [userId, newsletterId, channel],
  );

  if (!record) {
    throw createAppError('Failed to reset delivery record', {
      statusCode: 500,
      code: 'DATABASE_ERROR',
      context: { userId, newsletterId, channel },
    });
  }

  return record;
}

export async function markAsSent(deliveryId: number, attempts: number): Promise<void> {
  await query(
    `UPDATE deliveries
     SET status = 'sent',
         attempts = $1,
         sent_at = NOW(),
         next_retry_at = NULL,
         last_error = NULL
     WHERE id = $2`,
    [attempts, deliveryId],
  );
}

export async function scheduleRetryOrFail(
  deliveryId: number,
  currentAttempts: number,
  errorMessage: string,
): Promise<RetryScheduleResult> {
  const nextAttemptNumber = currentAttempts + 1;
  const delayMinutes = RETRY_DELAYS_MINUTES[nextAttemptNumber - 1];

  if (delayMinutes !== undefined) {
    await query(
      `UPDATE deliveries
       SET status = 'pending',
           attempts = $1,
           next_retry_at = NOW() + ($2 || ' minutes')::INTERVAL,
           last_error = $3
       WHERE id = $4`,
      [nextAttemptNumber, delayMinutes, errorMessage, deliveryId],
    );
    return { status: 'pending', nextAttemptNumber, delayMinutes };
  }

  await query(
    `UPDATE deliveries
     SET status = 'failed',
         attempts = $1,
         next_retry_at = NULL,
         last_error = $2
     WHERE id = $3`,
    [nextAttemptNumber, errorMessage, deliveryId],
  );
  return { status: 'failed', nextAttemptNumber };
}

export async function findDueRetries(
  limit = 50,
  channel: SingleChannel = 'telegram',
): Promise<DueRetryRow[]> {
  return queryMany<DueRetryRow>(
    `SELECT d.id, d.user_id, d.newsletter_id, d.channel, d.attempts,
            u.telegram_id, u.email, u.status AS user_status, u.delivery_channel
     FROM deliveries d
     JOIN users u ON u.id = d.user_id
     WHERE d.channel = $2
       AND d.status = 'pending'
       AND d.next_retry_at IS NOT NULL
       AND d.next_retry_at <= NOW()
     ORDER BY d.next_retry_at ASC
     LIMIT $1`,
    [limit, channel],
  );
}
