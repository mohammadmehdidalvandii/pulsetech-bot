import type { Bot, Context } from 'grammy';
import * as userRepo from '../../repositories/user.repo.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import {
  buildProfileInlineKeyboard,
  buildReferralShareKeyboard,
  USER_BUTTONS,
} from '../keyboards/user.keyboard.js';
import { formatProfileMessage, formatReferralInviteMessage, MESSAGES } from '../messages.js';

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
      await reportError({
        context: 'telegram.command.profile',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: ctx.from.id,
        },
      });
      await ctx.reply('⚠️ خطایی در دریافت اطلاعات پروفایل رخ داد. لطفاً دوباره تلاش کنید.');
    }
  }

  async function sendReferralInvite(ctx: C, referralCode: string): Promise<void> {
    const botUsername = ctx.me?.username;
    const shareKeyboard = buildReferralShareKeyboard(botUsername, referralCode);

    await ctx.reply(formatReferralInviteMessage(botUsername, referralCode), {
      parse_mode: 'HTML',
      ...(shareKeyboard ? { reply_markup: shareKeyboard } : {}),
    });
  }

  async function handleReferral(ctx: C): Promise<void> {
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

      await sendReferralInvite(ctx, user.referral_code);
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.command.referral',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: ctx.from.id,
        },
      });
      await ctx.reply('⚠️ خطایی در ساخت لینک دعوت رخ داد. لطفاً دوباره تلاش کنید.');
    }
  }

  bot.command(['status', 'profile'], handleProfile);
  bot.hears(USER_BUTTONS.PROFILE, handleProfile);
  bot.hears(USER_BUTTONS.REFERRAL, handleReferral);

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
      await sendReferralInvite(ctx, user.referral_code);
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.callback.profile.referral_link',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: ctx.from.id,
        },
      });
      await ctx.answerCallbackQuery({
        text: '⚠️ خطایی در ساخت لینک دعوت رخ داد.',
        show_alert: true,
      });
    }
  });
}
