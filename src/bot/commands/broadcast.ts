import type { Bot, Context } from 'grammy';
import { broadcastAdminMessage } from '../../services/adminMessage.service.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { isAdmin } from './stats.js';

let isBroadcasting = false;

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function registerBroadcastCommand<C extends Context = Context>(bot: Bot<C>): void {
  bot.hears(/^\/broadcast(?:@\w+)?(?:\s+([\s\S]+))?$/i, async (ctx) => {
    if (!isAdmin(ctx) || !ctx.from) {
      return;
    }

    const messageText = (ctx.match?.[1] ?? '').trim();
    if (!messageText) {
      await ctx.reply(
        '⚠️ متن پیام همگانی را بعد از دستور بنویسید.\n\nنمونه:\n<code>/broadcast سلام به همه همراهان پالس‌تک!</code>',
        { parse_mode: 'HTML' },
      );
      return;
    }

    if (isBroadcasting) {
      await ctx.reply('⚠️ یک ارسال همگانی هم‌اکنون در حال انجام است. لطفاً تا پایان آن صبر کنید.');
      return;
    }

    isBroadcasting = true;
    const chatId = ctx.chat.id;
    const adminTelegramId = ctx.from.id;

    await ctx.reply(
      '⏳ ارسال پیام همگانی در پس‌زمینه شروع شد. گزارش نهایی پس از اتمام ارسال می‌شود...',
    );

    void broadcastAdminMessage(bot as unknown as Bot, messageText, adminTelegramId)
      .then(async (stats) => {
        await bot.api.sendMessage(
          chatId,
          `📢 <b>گزارش ارسال همگانی:</b>\n\n` +
            `👥 کل کاربران فعال: <b>${stats.total}</b>\n` +
            `✅ ارسال موفق: <b>${stats.sent}</b>\n` +
            `🚫 بلاک کرده: <b>${stats.blocked}</b>\n` +
            `⚠️ خطای ارسال: <b>${stats.failed}</b>`,
          { parse_mode: 'HTML' },
        );
      })
      .catch(async (err: unknown) => {
        await reportError({
          context: 'telegram.command.broadcast.background',
          error: err,
          severity: ErrorSeverity.ERROR,
        });
        await bot.api
          .sendMessage(chatId, `❌ خطا در ارسال همگانی: ${getErrorMessage(err)}`)
          .catch(() => {});
      })
      .finally(() => {
        isBroadcasting = false;
      });
  });
}
