import type { Bot, Context } from 'grammy';
import { findByTelegramId, updatePreferredHour } from '../../repositories/user.repo.js';
import { ALLOWED_DELIVERY_HOURS } from '../../types/index.js';
import { buildDeliveryHourKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import {
  formatHourLabel,
  getDeliveryHourMenuMessage,
  getDeliveryHourUpdatedMessage,
  MESSAGES,
} from '../messages.js';

function isAllowedHour(value: number): boolean {
  return Number.isInteger(value) && (ALLOWED_DELIVERY_HOURS as readonly number[]).includes(value);
}

export function registerDeliveryHourHandler<C extends Context = Context>(bot: Bot<C>): void {
  bot.hears(USER_BUTTONS.DELIVERY_HOUR, async (ctx) => {
    if (!ctx.from) {
      return;
    }

    const user = await findByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply(MESSAGES.STATUS_NOT_FOUND, { parse_mode: 'HTML' });
      return;
    }

    const currentHour = user.preferred_hour ?? 9;

    await ctx.reply(getDeliveryHourMenuMessage(currentHour), {
      parse_mode: 'HTML',
      reply_markup: buildDeliveryHourKeyboard(currentHour),
    });
  });

  bot.on('callback_query:data', async (ctx, next) => {
    const data = ctx.callbackQuery.data;
    if (!data.startsWith('set_hour:')) {
      return next();
    }

    if (!ctx.from) {
      return;
    }

    const selectedHour = Number(data.replace('set_hour:', ''));
    if (!isAllowedHour(selectedHour)) {
      await ctx.answerCallbackQuery({ text: 'ساعت انتخاب‌شده نامعتبر است.', show_alert: true });
      return;
    }

    const existingUser = await findByTelegramId(ctx.from.id);
    if (!existingUser) {
      await ctx.answerCallbackQuery({ text: 'حساب کاربری پیدا نشد.', show_alert: true });
      return;
    }

    if (existingUser.preferred_hour === selectedHour) {
      await ctx.answerCallbackQuery({
        text: `هم‌اکنون روی ساعت ${formatHourLabel(selectedHour)} تنظیم است`,
      });
      return;
    }

    const updatedUser = await updatePreferredHour(ctx.from.id, selectedHour);
    if (!updatedUser) {
      await ctx.answerCallbackQuery({ text: 'خطا در به‌روزرسانی ساعت ارسال.', show_alert: true });
      return;
    }

    await ctx.editMessageText(getDeliveryHourMenuMessage(updatedUser.preferred_hour), {
      parse_mode: 'HTML',
      reply_markup: buildDeliveryHourKeyboard(updatedUser.preferred_hour),
    });

    await ctx.answerCallbackQuery({
      text: `✅ روی ساعت ${formatHourLabel(updatedUser.preferred_hour)} تنظیم شد`,
    });

    await ctx.reply(getDeliveryHourUpdatedMessage(updatedUser.preferred_hour), {
      parse_mode: 'HTML',
    });
  });
}
