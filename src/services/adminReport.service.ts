import type { Bot, Context } from 'grammy';
import { env } from '../config/env.js';
import type { BroadcastStats } from '../types/broadcast.type.js';

function formatBroadcastReport(stats: BroadcastStats): string {
  const hourLine =
    stats.target_hour !== undefined ? `🕒 ساعت هدف: ${stats.target_hour}:00` : '🕒 ارسال: همگانی';

  return [
    '📊 <b>گزارش ارسال خبرنامه PulseTech</b>',
    '',
    `📰 عنوان: ${stats.newsletter_title} (#${stats.newsletter_id})`,
    hourLine,
    `📌 تعداد خبرهای منتشرشده: ${stats.published_news_items}`,
    '',
    '<b>تلگرام:</b>',
    `🎯 مخاطبین هدف: ${stats.targeted_subscribers}`,
    `✅ ارسال موفق: ${stats.successful_deliveries}`,
    `⏭ تکراری (رد شده): ${stats.skipped_duplicates}`,
    `🔁 در صف تلاش مجدد: ${stats.retry_scheduled}`,
    `🚫 بلاک‌شده: ${stats.blocked_subscribers}`,
    `❌ ناموفق: ${stats.failed_deliveries}`,
    '',
    '<b>ایمیل:</b>',
    `✅ ارسال موفق: ${stats.email_sent}`,
    `🔁 در صف تلاش مجدد: ${stats.email_retry_scheduled}`,
    `❌ ناموفق: ${stats.email_failed}`,
    '',
    '<b>وضعیت کلی کاربران:</b>',
    `👥 کاربران فعال: ${stats.active_subscribers}`,
    `🆕 کاربران جدید ۲۴ ساعت اخیر: ${stats.new_subscribers_today}`,
    `🚫 کل بلاک‌شده‌ها: ${stats.total_blocked_subscribers ?? 0}`,
  ].join('\n');
}

export async function sendBroadcastReportToAdmin<C extends Context = Context>(
  bot: Bot<C>,
  stats: BroadcastStats,
): Promise<void> {
  const adminId = env.adminTelegramId;
  if (!adminId) {
    return;
  }

  if (stats.targeted_subscribers === 0) {
    return;
  }

  const message = formatBroadcastReport(stats);
  await bot.api.sendMessage(adminId, message, { parse_mode: 'HTML' });
}
