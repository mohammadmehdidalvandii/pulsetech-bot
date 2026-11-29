import { env } from '../../config/env.js';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import { buildTelegramMessages } from '../../services/splitter.service.js';
import { reportError, ErrorSeverity } from '../../services/error.service.js';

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

      for (const text of messages) {
        await ctx.reply(text, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        });
      }
    } catch (err) {
      await reportError({
        context: 'telegram.command.preview',
        error: err,
        severity: ErrorSeverity.ERROR,
      });
      await ctx.reply('❌ خطا در ساخت پیش‌نمایش خبرنامه.');
    }
  });
}