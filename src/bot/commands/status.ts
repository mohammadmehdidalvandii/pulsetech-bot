import type { Bot, Context } from 'grammy';
import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import {
  buildProfileInlineKeyboard,
  buildReferralShareKeyboard,
  USER_BUTTONS,
} from '../keyboards/user.keyboard.js';
import { formatProfileMessage, formatReferralInviteMessage, MESSAGES } from '../messages.js';

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function registerStatusCommand<C extends Context = Context>(bot: Bot<C>): void {
  async function handleProfile(ctx: C): Promise<void> {
    if (!ctx.from) {
      return;
    }

    try {
      const user = await userRepo.findByTelegramId(ctx.from.id);

      if (!user) {
        await ctx.reply(MESSAGES.STATUS_NOT_FOUND, {
          parse_mode: 'HTML',
          reply_markup: { remove_keyboard: true },
        });
        return;
      }

      await ctx.reply(formatProfileMessage(user), {
        parse_mode: 'HTML',
        reply_markup: buildProfileInlineKeyboard(),
      });
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      console.error('❌ Error in profile command:', message);
      await logEvent('db_error', { command: '/profile', error: message });
      await ctx.reply('⚠️ خطایی در دریافت اطلاعات پروفایل رخ داد. لطفاً دوباره تلاش کنید.');
    }
  }

  bot.command(['status', 'profile'], handleProfile);
  bot.hears(USER_BUTTONS.PROFILE, handleProfile);

  bot.callbackQuery('profile:referral_link', async (ctx) => {
    if (!ctx.from) {
      return;
    }

    try {
      const user = await userRepo.findByTelegramId(ctx.from.id);
      if (!user) {
        await ctx.answerCallbackQuery({
          text: 'حساب کاربری پیدا نشد. لطفاً /start را بزنید.',
          show_alert: true,
        });
        return;
      }

      await ctx.answerCallbackQuery();

      const botUsername = ctx.me?.username;
      const shareKeyboard = buildReferralShareKeyboard(botUsername, user.referral_code);

      await ctx.reply(formatReferralInviteMessage(botUsername, user.referral_code), {
        parse_mode: 'HTML',
        ...(shareKeyboard ? { reply_markup: shareKeyboard } : {}),
      });
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      console.error('❌ Error generating referral link:', message);
      await ctx.answerCallbackQuery({
        text: '⚠️ خطایی در ساخت لینک دعوت رخ داد.',
        show_alert: true,
      });
    }
  });
}
