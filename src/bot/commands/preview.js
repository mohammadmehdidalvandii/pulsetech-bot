import { HttpError } from 'grammy';
import { env } from '../../config/env.js';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import { buildTelegramMessages } from '../../services/splitter.service.js';
import { reportError, ErrorSeverity } from '../../services/error.service.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAdmin(ctx) {
  const senderId = String(ctx.from?.id || '');
  const adminId = String(env.adminTelegramId || '').trim();
  return Boolean(adminId && senderId === adminId);
}

export function registerPreviewCommand(bot) {
  bot.command('preview', async (ctx) => {
    if (!isAdmin(ctx)) return;

    try {
      const rawArg = (ctx.match || '').trim();
      let newsletter = null;

      if (rawArg) {
        const newsletterId = Number(rawArg);
        if (!newsletterId || Number.isNaN(newsletterId)) {
          await ctx.reply('⚠️ فرمت دستور صحیح نیست.\nمثال:\n/preview\n/preview 8');
          return;
        }
        newsletter = await newsletterRepo.findById(newsletterId);
        if (!newsletter) {
          await ctx.reply(`❌ خبرنامه‌ای با شناسه #${newsletterId} پیدا نشد.`);
          return;
        }
      } else {
        newsletter = await newsletterRepo.findLatest();
        if (!newsletter) {
          await ctx.reply('📭 هنوز هیچ خبرنامه‌ای در دیتابیس ثبت نشده است.');
          return;
        }
      }

      const messages = buildTelegramMessages(newsletter);

      await ctx.reply(
        `🧪 <b>پیش‌نمایش ادمین — خبرنامه #${newsletter.id}</b>\n` +
          `• تعداد کل خبرها: <b>${newsletter.items_count}</b>\n` +
          `• تعداد بخش‌های پیام تلگرام: <b>${messages.length}</b>`,
        { parse_mode: 'HTML' }
      );

      for (let i = 0; i < messages.length; i++) {
        if (i > 0) await sleep(500);
        await ctx.reply(messages[i], {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        });
      }
    } catch (err) {
      const isNetworkError =
        err instanceof HttpError ||
        String(err?.message || '').includes('Network request for');

      await reportError({
        context: 'telegram.command.preview',
        error: err,
        severity: isNetworkError ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
      });
      await ctx.reply('⚠️ اختلال موقت شبکه هنگام ارسال پیش‌نمایش رخ داد. دوباره امتحان کن.');
    }
  });
}