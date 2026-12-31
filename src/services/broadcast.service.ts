import type { Bot, Context } from 'grammy';
import { query } from '../db/query.js';
import { logEvent } from '../repositories/event.repo.js';
import * as newsletterRepo from '../repositories/newsletter.repo.js';
import * as userRepo from '../repositories/user.repo.js';
import type {
  BroadcastOptions,
  BroadcastStats,
  NoNewsBroadcastResult,
  NoNewsOutcome,
  SummaryRow,
} from '../types/broadcast.type.js';
import { chunkArray } from '../utils/array.js';
import { isBlockedError } from '../utils/telegramErrors.js';
import { sleep } from '../utils/time.js';
import { deliverNewsletterToUser } from './delivery.service.js';
import { deliverNewsletterByEmail } from './emailDelivery.service.js';

export type { BroadcastOptions, BroadcastStats, NoNewsBroadcastResult };

const NO_NEWS_MESSAGE = '📰 امروز خبر جدیدی تا این لحظه منتشر نشد.';
const TELEGRAM_BATCH_SIZE = 10;
const TELEGRAM_BATCH_DELAY_MS = 1000;
const EMAIL_BATCH_SIZE = 10;
const EMAIL_BATCH_DELAY_MS = 1500;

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

  const telegramUsers = targetUsers.filter((user) => {
    const channel = user.delivery_channel || 'telegram';
    return channel === 'telegram' || channel === 'both';
  });

  const emailUsers = targetUsers.filter((user) => {
    const channel = user.delivery_channel || 'telegram';
    return (channel === 'email' || channel === 'both') && Boolean(user.email);
  });

  await logEvent('broadcast_started', {
    newsletter_id: newsletter.id,
    target_hour: options.hour ?? null,
    target_users: targetUsers.length,
    telegram_targets: telegramUsers.length,
    email_targets: emailUsers.length,
    telegram_batch_size: TELEGRAM_BATCH_SIZE,
    email_batch_size: EMAIL_BATCH_SIZE,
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

  const deliveredUserIds = new Set<number>();

  // 1) Telegram broadcast (batches of 10)
  const telegramBatches = chunkArray(telegramUsers, TELEGRAM_BATCH_SIZE);
  for (let i = 0; i < telegramBatches.length; i++) {
    const batch = telegramBatches[i];
    if (!batch) {
      continue;
    }

    const results = await Promise.allSettled(
      batch.map(async (user) => {
        const telegramRes = await deliverNewsletterToUser(bot as unknown as Bot, user, newsletter);
        return { userId: user.id, telegramRes };
      }),
    );

    for (const res of results) {
      if (res.status === 'fulfilled') {
        const { userId, telegramRes } = res.value;

        if (telegramRes.outcome === 'sent') {
          stats.successful_deliveries++;
          deliveredUserIds.add(userId);
        } else if (telegramRes.outcome === 'blocked') {
          stats.blocked_subscribers++;
        } else if (telegramRes.outcome === 'pending') {
          stats.retry_scheduled++;
        } else if (telegramRes.outcome === 'skipped_duplicate') {
          stats.skipped_duplicates++;
        } else if (telegramRes.outcome === 'failed') {
          stats.failed_deliveries++;
        }
      } else {
        stats.failed_deliveries++;
      }
    }

    if (i < telegramBatches.length - 1) {
      await sleep(TELEGRAM_BATCH_DELAY_MS);
    }
  }

  // 2) Email broadcast (independent batches of 10)
  const emailBatches = chunkArray(emailUsers, EMAIL_BATCH_SIZE);
  for (let i = 0; i < emailBatches.length; i++) {
    const batch = emailBatches[i];
    if (!batch) {
      continue;
    }

    const results = await Promise.allSettled(
      batch.map(async (user) => {
        const emailRes = await deliverNewsletterByEmail(user, newsletter);
        return { userId: user.id, emailRes };
      }),
    );

    for (const res of results) {
      if (res.status === 'fulfilled') {
        const { userId, emailRes } = res.value;

        if (emailRes.outcome === 'sent') {
          stats.email_sent++;
          deliveredUserIds.add(userId);
        } else if (emailRes.outcome === 'pending') {
          stats.email_retry_scheduled++;
        } else if (emailRes.outcome === 'failed') {
          stats.email_failed++;
        }
      } else {
        stats.email_failed++;
      }
    }

    if (i < emailBatches.length - 1) {
      await sleep(EMAIL_BATCH_DELAY_MS);
    }
  }

  if (deliveredUserIds.size > 0) {
    await userRepo.markNewsletterSentToday([...deliveredUserIds]);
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
  options: BroadcastOptions = {},
): Promise<NoNewsBroadcastResult> {
  const activeUsers =
    options.hour !== undefined
      ? await userRepo.findActiveByHour(options.hour)
      : await userRepo.findAllActive();

  const userBatches = chunkArray(activeUsers, TELEGRAM_BATCH_SIZE);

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
      await sleep(TELEGRAM_BATCH_DELAY_MS);
    }
  }

  const result: NoNewsBroadcastResult = {
    sent: sentCount,
    blocked: blockedCount,
    failed: failedCount,
  };

  await logEvent('no_news_notification_sent', {
    ...result,
    target_hour: options.hour ?? null,
  });
  return result;
}
