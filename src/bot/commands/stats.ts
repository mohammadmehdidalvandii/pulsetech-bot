import { type Bot, type Context, InlineKeyboard } from 'grammy';
import { getReferralStats, getSystemStats } from '../../repositories/stats.repo.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { getErrorMessage } from '../../utils/error.js';
import { escapeHtml } from '../../utils/html.js';
import { isAdmin } from '../middlewares/admin.js';

const STATS_REFRESH_CALLBACK = 'stats:refresh';

function formatTehranDate(dateValue: Date | string | null | undefined): string {
  if (!dateValue) {
    return 'نامشخص';
  }

  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(dateValue));
  } catch {
    return String(dateValue);
  }
}

function buildStatsKeyboard(): InlineKeyboard {
  return new InlineKeyboard().text('🔄 به‌روزرسانی', STATS_REFRESH_CALLBACK);
}

async function buildStatsReport(): Promise<string> {
  const [{ users, channels, latestNewsletter, totals, health }, { summary, topReferrers }] =
    await Promise.all([getSystemStats(), getReferralStats(5)]);

  let latestSection = '📭 هنوز هیچ خبرنامه‌ای منتشر نشده است.';
  if (latestNewsletter) {
    latestSection =
      `📰 <b>آخرین خبرنامه (#${latestNewsletter.id}):</b>\n` +
      `• عنوان: ${escapeHtml(latestNewsletter.title)}\n` +
      `• تعداد خبرها: <b>${latestNewsletter.items_count}</b>\n` +
      `• زمان انتشار: ${formatTehranDate(latestNewsletter.created_at)}\n` +
      `• وضعیت ارسال: ✅ <b>${latestNewsletter.sent}</b> | ⏳ <b>${latestNewsletter.pending}</b> | ❌ <b>${latestNewsletter.failed}</b>`;
  }

  const topReferrersSection =
    topReferrers.length > 0
      ? topReferrers
          .map((user, index) => {
            const label = user.username
              ? `@${escapeHtml(user.username)}`
              : `<code>${escapeHtml(user.telegram_id)}</code>`;
            return `${index + 1}. ${label} — <b>${user.total_referrals}</b> دعوت | ⭐️ <b>${user.stars_balance}</b>`;
          })
          .join('\n')
      : '• هنوز دعوت موفقی ثبت نشده است.';

  return (
    `📊 <b>گزارش وضعیت PulseTech</b>\n\n` +
    `👥 <b>کاربران:</b>\n` +
    `• کل ثبت‌نامی‌ها: <b>${users.total}</b>\n` +
    `• فعال (Active): <b>${users.active}</b>\n` +
    `• بلاک‌شده (Blocked): <b>${users.blocked}</b>\n` +
    `• لغو اشتراک (Unsubscribed): <b>${users.unsubscribed}</b>\n` +
    `• عضو جدید (۲۴ ساعت اخیر): <b>+${users.new_24h}</b>\n` +
    `• عضو جدید (۷ روز اخیر): <b>+${users.new_7d}</b>\n\n` +
    `📡 <b>کانال‌های دریافت (کاربران فعال):</b>\n` +
    `• فقط تلگرام (Telegram): <b>${channels?.telegram ?? 0}</b>\n` +
    `• فقط ایمیل (Email): <b>${channels?.email ?? 0}</b>\n` +
    `• هر دو کانال (Both): <b>${channels?.both ?? 0}</b>\n\n` +
    `🔗 <b>رفرال‌ها:</b>\n` +
    `• کل دعوت‌های موفق: <b>${summary.total_referrals}</b>\n` +
    `• معرف‌های فعال: <b>${summary.unique_inviters}</b>\n` +
    `• دعوت جدید (۲۴ ساعت / ۷ روز): <b>+${summary.referrals_24h}</b> / <b>+${summary.referrals_7d}</b>\n` +
    `• مجموع ستاره‌ها: ⭐️ <b>${summary.total_stars_distributed}</b>\n` +
    `🏆 <b>برترین معرف‌ها:</b>\n${topReferrersSection}\n\n` +
    `${latestSection}\n\n` +
    `📈 <b>آمار کل و سلامت سیستم:</b>\n` +
    `• کل خبرنامه‌های منتشرشده: <b>${totals.total_newsletters}</b>\n` +
    `• مجموع پیام‌های تحویل‌شده: <b>${totals.total_deliveries_sent}</b>\n` +
    `• خطاهای ۲۴ ساعت اخیر: 🚨 <b>${health.errors_24h}</b> | ⚠️ <b>${health.warnings_24h}</b>\n\n` +
    `⏱ <i>آخرین به‌روزرسانی: ${formatTehranDate(new Date())}</i>`
  );
}

export async function sendStatsReport(ctx: Context): Promise<void> {
  if (!isAdmin(ctx)) {
    return;
  }

  try {
    const report = await buildStatsReport();
    await ctx.reply(report, {
      parse_mode: 'HTML',
      reply_markup: buildStatsKeyboard(),
    });
  } catch (err: unknown) {
    await reportError({
      context: 'telegram.command.stats',
      error: err,
      severity: ErrorSeverity.ERROR,
    });
    await ctx.reply('❌ خطا در دریافت آمار سیستم.');
  }
}

export function registerStatsCommand<C extends Context = Context>(bot: Bot<C>): void {
  bot.command('stats', sendStatsReport);

  bot.callbackQuery(STATS_REFRESH_CALLBACK, async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx
        .answerCallbackQuery({ text: 'دسترسی مجاز نیست.', show_alert: true })
        .catch(() => {});
      return;
    }

    try {
      const report = await buildStatsReport();
      await ctx.editMessageText(report, {
        parse_mode: 'HTML',
        reply_markup: buildStatsKeyboard(),
      });
      await ctx.answerCallbackQuery({ text: '✅ آمار به‌روزرسانی شد.' }).catch(() => {});
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      if (message.includes('message is not modified')) {
        await ctx.answerCallbackQuery({ text: 'آمار تغییری نکرده است.' }).catch(() => {});
        return;
      }

      await reportError({
        context: 'telegram.callback.stats.refresh',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: ctx.from?.id,
        },
      });
      await ctx
        .answerCallbackQuery({ text: '❌ خطا در به‌روزرسانی آمار.', show_alert: true })
        .catch(() => {});
    }
  });
}
