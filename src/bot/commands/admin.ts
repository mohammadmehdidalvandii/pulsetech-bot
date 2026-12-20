import type { Bot, Context } from 'grammy';
import * as userRepo from '../../repositories/user.repo.js';
import { ADMIN_BUTTONS, buildAdminKeyboard } from '../keyboards/admin.keyboard.js';
import { buildUserKeyboard } from '../keyboards/user.keyboard.js';
import { isAdmin } from '../middlewares/admin.js';
import { sendNewsletterPreview } from './preview.js';
import { handleAdminScheduleTest, promptAdminScheduleTestHour } from './scheduleTest.js';
import { sendStatsReport } from './stats.js';
import { triggerAdminTestError } from './testError.js';

export function registerAdminPanel<C extends Context = Context>(bot: Bot<C>): void {
  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }

    await ctx.reply('🛠 <b>پنل مدیریت PulseTech</b>\nیکی از گزینه‌های زیر را انتخاب کنید:', {
      parse_mode: 'HTML',
      reply_markup: buildAdminKeyboard(),
    });
  });

  bot.hears(ADMIN_BUTTONS.STATS, async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }
    await sendStatsReport(ctx);
  });

  bot.hears(ADMIN_BUTTONS.PREVIEW, async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }
    await sendNewsletterPreview(ctx);
  });

  bot.hears(ADMIN_BUTTONS.BROADCAST, async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }
    await ctx.reply(
      '📢 <b>راهنمای ارسال پیام همگانی:</b>\n\n' +
        'متن خود را بعد از دستور <code>/broadcast</code> بنویسید و ارسال کنید:\n' +
        '<code>/broadcast سلام به همه همراهان پالس‌تک!</code>',
      { parse_mode: 'HTML' },
    );
  });

  bot.hears(ADMIN_BUTTONS.TEST_ERROR, async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }
    await triggerAdminTestError(ctx);
  });

  bot.hears(ADMIN_BUTTONS.TEST_SCHEDULE, async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }
    await promptAdminScheduleTestHour(ctx);
  });

  bot.callbackQuery(/^admin_test_schedule:(\d+|now)$/, async (ctx) => {
    if (!isAdmin(ctx)) {
      await ctx.answerCallbackQuery({ text: 'دسترسی غیرمجاز', show_alert: true });
      return;
    }

    await ctx.answerCallbackQuery();

    const rawValue = ctx.match[1];
    const parsedHour = rawValue === 'now' ? undefined : Number(rawValue);

    await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => {});
    await handleAdminScheduleTest(ctx, parsedHour);
  });

  bot.command('test_schedule', async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }

    const arg = typeof ctx.match === 'string' ? ctx.match.trim() : '';
    const parsedHour = arg ? Number(arg) : undefined;

    if (
      parsedHour !== undefined &&
      (!Number.isInteger(parsedHour) || parsedHour < 0 || parsedHour > 23)
    ) {
      await ctx.reply('فرمت صحیح: <code>/test_schedule 11</code>', { parse_mode: 'HTML' });
      return;
    }

    await handleAdminScheduleTest(ctx, parsedHour);
  });

  bot.hears(ADMIN_BUTTONS.CLOSE, async (ctx) => {
    if (!isAdmin(ctx)) {
      return;
    }
    await ctx.reply('✅ پنل مدیریت بسته شد. برای بازگشت به پنل مدیریت /admin را بزنید.', {
      reply_markup: { remove_keyboard: true },
    });
  });

  bot.hears(ADMIN_BUTTONS.SWITCH_TO_USER, async (ctx) => {
    if (!isAdmin(ctx) || !ctx.from) {
      return;
    }

    const user = await userRepo.findByTelegramId(ctx.from.id).catch(() => null);
    await ctx.reply('👤 منوی کاربر فعال شد. برای بازگشت به پنل مدیریت /admin را بزنید.', {
      reply_markup: buildUserKeyboard(user ? user.status === 'active' : true),
    });
  });
}
