import type { Bot, Context } from 'grammy';
import { query } from '../db/query.js';
import { logEvent } from '../repositories/event.repo.js';
import * as newsletterRepo from '../repositories/newsletter.repo.js';
import * as userRepo from '../repositories/user.repo.js';
import { chunkArray } from '../utils/array.js';
import { isBlockedError } from '../utils/telegramErrors.js';
import { sleep } from '../utils/time.js';
import { deliverNewsletterToUser } from './delivery.service.js';
import { deliverNewsletterByEmail } from './emailDelivery.service.js';

const NO_NEWS_MESSAGE = '📰 امروز خبر جدیدی تا این لحظه منتشر نشد.';
const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 1000;

export interface BroadcastOptions {
  hour?: number;
}

export interface BroadcastStats extends Record<string, unknown> {
  newsletter_id: number;
  newsletter_title: string;
  target_hour?: number;
  published_news_items: number;
  targeted_subscribers: number;
  active_subscribers: number;
  new_subscribers_today: number;
  successful_deliveries: number;
  failed_deliveries: number;
  retry_scheduled: number;
  blocked_subscribers: number;
  skipped_duplicates: number;
  email_sent: number;
  email_failed: number;
  email_retry_scheduled: number;
  total_blocked_subscribers?: number;
}

export interface NoNewsBroadcastResult extends Record<string, unknown> {
  sent: number;
  blocked: number;
  failed: number;
}

interface SummaryRow {
  total_active: number;
  new_today: number;
  total_blocked: number;
}

type NoNewsOutcome = 'sent' | 'blocked' | 'failed';

export async function broadcastNewsletter<C extends Context = Context>(
  bot: Bot<C>,
  newsletterId: number,
  options: BroadcastOptions = {},
): Promise<BroadcastStats> {
  const newsletter = await newsletterRepo.findById(newsletterId);
  if (!newsletter) {
    throw new Error(`Newsletter with ID ${newsletterId} not found`);
  }

  const targetUsers =
    options.hour !== undefined
      ? await userRepo.findActiveByHour(options.hour)
      : await userRepo.findAllActive();

  await logEvent('broadcast_started', {
    newsletter_id: newsletter.id,
    target_hour: options.hour ?? null,
    target_users: targetUsers.length,
    batch_size: BATCH_SIZE,
  });

  const stats: BroadcastStats = {
    newsletter_id: newsletter.id,
    newsletter_title: newsletter.title,
    ...(options.hour !== undefined ? { target_hour: options.hour } : {}),
    published_news_items: newsletter.items_count,
    targeted_subscribers: targetUsers.length,
    active_subscribers: targetUsers.length,
    new_subscribers_today: 0,
    successful_deliveries: 0,
    failed_deliveries: 0,
    retry_scheduled: 0,
    blocked_subscribers: 0,
    skipped_duplicates: 0,
    email_sent: 0,
    email_failed: 0,
    email_retry_scheduled: 0,
  };

  const deliveredUserIds: number[] = [];
  const userBatches = chunkArray(targetUsers, BATCH_SIZE);

  for (let i = 0; i < userBatches.length; i++) {
    const batch = userBatches[i];
    if (!batch) {
      continue;
    }

    const results = await Promise.allSettled(
      batch.map(async (user) => {
        const [telegramRes, emailRes] = await Promise.all([
          deliverNewsletterToUser(bot as unknown as Bot, user, newsletter),
          deliverNewsletterByEmail(user, newsletter),
        ]);
        return { userId: user.id, telegramRes, emailRes };
      }),
    );

    for (const res of results) {
      if (res.status === 'fulfilled') {
        const { userId, telegramRes, emailRes } = res.value;

        if (telegramRes.outcome === 'sent') stats.successful_deliveries++;
        else if (telegramRes.outcome === 'blocked') stats.blocked_subscribers++;
        else if (telegramRes.outcome === 'pending') stats.retry_scheduled++;
        else if (telegramRes.outcome === 'skipped_duplicate') stats.skipped_duplicates++;
        else if (telegramRes.outcome === 'failed') stats.failed_deliveries++;

        if (emailRes.outcome === 'sent') stats.email_sent++;
        else if (emailRes.outcome === 'pending') stats.email_retry_scheduled++;
        else if (emailRes.outcome === 'failed') stats.email_failed++;

        if (telegramRes.outcome === 'sent' || emailRes.outcome === 'sent') {
          deliveredUserIds.push(userId);
        }
      } else {
        stats.failed_deliveries++;
      }
    }

    if (i < userBatches.length - 1) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  if (deliveredUserIds.length > 0) {
    await userRepo.markNewsletterSentToday(deliveredUserIds);
  }

  const summaryRes = await query<SummaryRow>(`
    SELECT
      (SELECT COUNT(*)::int FROM users WHERE status = 'active') AS total_active,
      (SELECT COUNT(*)::int FROM users WHERE created_at >= NOW() - INTERVAL '24 hours') AS new_today,
      (SELECT COUNT(*)::int FROM users WHERE status = 'blocked') AS total_blocked
  `);

  const summary = summaryRes.rows[0];
  if (summary) {
    stats.active_subscribers = summary.total_active;
    stats.new_subscribers_today = summary.new_today;
    stats.total_blocked_subscribers = summary.total_blocked;
  }

  await logEvent('broadcast_completed', stats);
  return stats;
}

export async function broadcastNoNews<C extends Context = Context>(
  bot: Bot<C>,
): Promise<NoNewsBroadcastResult> {
  const activeUsers = await userRepo.findAllActive();
  const userBatches = chunkArray(activeUsers, BATCH_SIZE);

  let sentCount = 0;
  let blockedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < userBatches.length; i++) {
    const batch = userBatches[i];
    if (!batch) {
      continue;
    }

    const results = await Promise.allSettled(
      batch.map(async (user): Promise<NoNewsOutcome> => {
        try {
          await bot.api.sendMessage(user.telegram_id, NO_NEWS_MESSAGE);
          return 'sent';
        } catch (err: unknown) {
          if (isBlockedError(err)) {
            await userRepo.updateStatus(user.id, 'blocked');
            await logEvent('user_blocked', {
              user_id: user.id,
              telegram_id: user.telegram_id,
            });
            return 'blocked';
          }
          return 'failed';
        }
      }),
    );

    for (const res of results) {
      if (res.status === 'fulfilled') {
        if (res.value === 'sent') sentCount++;
        else if (res.value === 'blocked') blockedCount++;
        else failedCount++;
      } else {
        failedCount++;
      }
    }

    if (i < userBatches.length - 1) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  const result: NoNewsBroadcastResult = {
    sent: sentCount,
    blocked: blockedCount,
    failed: failedCount,
  };

  await logEvent('no_news_notification_sent', result);
  return result;
}
