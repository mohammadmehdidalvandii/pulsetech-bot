import { env } from '../../config/env.js';
import { broadcastAdminMessage } from '../../services/adminMessage.service.js';
import { reportError, ErrorSeverity } from '../../services/error.service.js';
let isBroadcasting = false;
function isAdmin(ctx) {
    const senderId = String(ctx.from?.id || '');
    const adminId = String(env.adminTelegramId || '').trim();
    return Boolean(adminId && senderId === adminId);
}
export function registerBroadcastCommand(bot) {
    bot.hears(/^\/broadcast(?:@\w+)?(?:\s+([\s\S]+))?$/i, async (ctx) => {
        if (!isAdmin(ctx))
            return;
        const messageText = (ctx.match?.[1] || '').trim();
        if (!messageText) {
            await ctx.reply('⚠️ متن پیام همگانی را بعد از دستور بنویسید.\n\nنمونه:\n<code>/broadcast سلام به همه همراهان پالس‌تک!</code>', { parse_mode: 'HTML' });
            return;
        }
        if (isBroadcasting) {
            await ctx.reply('⚠️ یک ارسال همگانی هم‌اکنون در حال انجام است. لطفاً تا پایان آن صبر کنید.');
            return;
        }
        isBroadcasting = true;
        const chatId = ctx.chat.id;
        const adminTelegramId = ctx.from.id;
        await ctx.reply('⏳ ارسال پیام همگانی در پس‌زمینه شروع شد. گزارش نهایی پس از اتمام ارسال می‌شود...');
        broadcastAdminMessage(bot, messageText, adminTelegramId)
            .then(async (stats) => {
            await bot.api.sendMessage(chatId, `📢 <b>گزارش ارسال همگانی:</b>\n\n` +
                `👥 کل کاربران فعال: <b>${stats.total}</b>\n` +
                `✅ ارسال موفق: <b>${stats.sent}</b>\n` +
                `🚫 بلاک کرده: <b>${stats.blocked}</b>\n` +
                `⚠️ خطای ارسال: <b>${stats.failed}</b>`, { parse_mode: 'HTML' });
        })
            .catch(async (err) => {
            await reportError({
                context: 'telegram.command.broadcast.background',
                error: err,
                severity: ErrorSeverity.ERROR,
            });
            await bot.api
                .sendMessage(chatId, `❌ خطا در ارسال همگانی: ${err.message}`)
                .catch(() => { });
        })
            .finally(() => {
            isBroadcasting = false;
        });
    });
}
