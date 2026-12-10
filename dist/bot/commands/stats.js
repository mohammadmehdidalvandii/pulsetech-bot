import { env } from '../../config/env.js';
import { getSystemStats } from '../../repositories/stats.repo.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
export function isAdmin(ctx) {
    const senderId = String(ctx.from?.id ?? '');
    const adminId = String(env.adminTelegramId ?? '').trim();
    return Boolean(adminId && senderId === adminId);
}
function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
function formatTehranDate(dateValue) {
    if (!dateValue) {
        return 'نامشخص';
    }
    try {
        return new Intl.DateTimeFormat('fa-IR', {
            timeZone: 'Asia/Tehran',
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(dateValue));
    }
    catch {
        return String(dateValue);
    }
}
export async function sendStatsReport(ctx) {
    if (!isAdmin(ctx)) {
        return;
    }
    try {
        const { users, channels, latestNewsletter, totals, health } = await getSystemStats();
        let latestSection = '📭 هنوز هیچ خبرنامه‌ای منتشر نشده است.';
        if (latestNewsletter) {
            latestSection =
                `📰 <b>آخرین خبرنامه (#${latestNewsletter.id}):</b>\n` +
                    `• عنوان: ${escapeHtml(latestNewsletter.title)}\n` +
                    `• تعداد خبرها: <b>${latestNewsletter.items_count}</b>\n` +
                    `• زمان انتشار: ${formatTehranDate(latestNewsletter.created_at)}\n` +
                    `• وضعیت ارسال: ✅ <b>${latestNewsletter.sent}</b> | ⏳ <b>${latestNewsletter.pending}</b> | ❌ <b>${latestNewsletter.failed}</b>`;
        }
        const report = `📊 <b>گزارش وضعیت PulseTech</b>\n\n` +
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
            `${latestSection}\n\n` +
            `📈 <b>آمار کل و سلامت سیستم:</b>\n` +
            `• کل خبرنامه‌های منتشرشده: <b>${totals.total_newsletters}</b>\n` +
            `• مجموع پیام‌های تحویل‌شده: <b>${totals.total_deliveries_sent}</b>\n` +
            `• خطاهای ۲۴ ساعت اخیر: 🚨 <b>${health.errors_24h}</b> | ⚠️ <b>${health.warnings_24h}</b>`;
        await ctx.reply(report, { parse_mode: 'HTML' });
    }
    catch (err) {
        await reportError({
            context: 'telegram.command.stats',
            error: err,
            severity: ErrorSeverity.ERROR,
        });
        await ctx.reply('❌ خطا در دریافت آمار سیستم.');
    }
}
export function registerStatsCommand(bot) {
    bot.command('stats', sendStatsReport);
}
