import type { Bot, Context } from 'grammy';
import * as deliveryRepo from '../repositories/delivery.repo.js';
import * as newsletterRepo from '../repositories/newsletter.repo.js';
import { deliverNewsletterToUser } from '../services/delivery.service.js';
import { deliverNewsletterByEmail } from '../services/emailDelivery.service.js';
import { ErrorSeverity, reportError } from '../services/error.service.js';
import type { User } from '../types/index.js';

const POLL_INTERVAL_MS = 30 * 1000;

export function startRetryWorker<C extends Context = Context>(bot: Bot<C>): NodeJS.Timeout {
  let isProcessing = false;

  const processDueRetries = async (): Promise<void> => {
    if (isProcessing) {
      return;
    }
    isProcessing = true;

    try {
      const [dueTelegram, dueEmail] = await Promise.all([
        deliveryRepo.findDueRetries(50, 'telegram'),
        deliveryRepo.findDueRetries(50, 'email'),
      ]);

      const dueDeliveries = [...dueTelegram, ...dueEmail];

      for (const item of dueDeliveries) {
        if (item.user_status !== 'active') {
          await deliveryRepo.scheduleRetryOrFail(
            item.id,
            99,
            `Skipped retry: user status is ${item.user_status}`,
          );
          continue;
        }

        const newsletter = await newsletterRepo.findById(item.newsletter_id);
        if (!newsletter) {
          continue;
        }

        const now = new Date();
        const userPayload: User = {
          id: item.user_id,
          telegram_id: item.telegram_id,
          username: null,
          email: item.email,
          status: item.user_status,
          delivery_channel: item.delivery_channel ?? item.channel ?? 'telegram',
          subscribed_categories: [],
          preferred_hour: 9,
          last_sent_date: null,
          summary_daily_limit: 1,
          summary_used_today: 0,
          summary_last_reset: null,
          referral_code: '',
          referred_by: null,
          stars_balance: 0,
          total_referrals: 0,
          newsletters_received: 0,
          consent_given: true,
          consent_at: now,
          created_at: now,
          updated_at: now,
        };

        if (item.channel === 'email') {
          await deliverNewsletterByEmail(userPayload, newsletter);
        } else {
          await deliverNewsletterToUser(bot as unknown as Bot, userPayload, newsletter);
        }
      }
    } catch (err: unknown) {
      await reportError({
        context: 'worker.retry',
        error: err,
        severity: ErrorSeverity.ERROR,
      });
    } finally {
      isProcessing = false;
    }
  };

  const timer = setInterval(() => {
    void processDueRetries();
  }, POLL_INTERVAL_MS);

  console.log('⏱️ Retry worker started (polling every 30s)');
  return timer;
}
