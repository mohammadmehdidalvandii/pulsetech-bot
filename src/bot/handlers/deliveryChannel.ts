import { type Bot, type Context, InlineKeyboard } from 'grammy';
import { findByTelegramId, updateDeliveryChannel } from '../../repositories/user.repo.js';
import type { DeliveryChannel, User } from '../../types/index.js';
import { USER_BUTTONS } from '../keyboards/user.keyboard.js';

export const CHANNEL_LABELS: Record<DeliveryChannel, string> = {
  telegram: '📱 فقط تلگرام',
  email: '📧 فقط ایمیل',
  both: '📱📧 هر دو (تلگرام + ایمیل)',
};

const VALID_CHANNELS: readonly DeliveryChannel[] = ['telegram', 'email', 'both'];

export function isDeliveryChannel(value: string): value is DeliveryChannel {
  return (VALID_CHANNELS as readonly string[]).includes(value);
}

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildChannelInlineKeyboard(
  currentChannel: DeliveryChannel = 'telegram',
  isOnboarding = false,
): InlineKeyboard {
  const prefix = isOnboarding ? 'onb_channel' : 'channel';
  const getLabel = (key: DeliveryChannel): string =>
    !isOnboarding && currentChannel === key ? `✅ ${CHANNEL_LABELS[key]}` : CHANNEL_LABELS[key];

  return new InlineKeyboard()
    .text(getLabel('telegram'), `${prefix}:telegram`)
    .row()
    .text(getLabel('email'), `${prefix}:email`)
    .row()
    .text(getLabel('both'), `${prefix}:both`);
}

export function buildChannelMessage(
  user: Pick<User, 'email' | 'delivery_channel'>,
  isOnboarding = false,
): string {
  const safeEmail = user.email ? `<code>${escapeHtml(user.email)}</code>` : 'ثبت نشده';

  if (isOnboarding) {
    return (
      `✅ <b>دسته‌بندی‌های شما ثبت شد! (مرحله ۲ از ۲)</b>\n` +
      `<b>📬 تنظیم کانال دریافت خبرنامه</b>\n\n` +
      `ایمیل ثبت‌شده: ${safeEmail}\n\n` +
      `انتخاب کنید خبرنامه روزانه برایتان از چه طریقی ارسال شود:`
    );
  }

  const currentLabel = CHANNEL_LABELS[user.delivery_channel] ?? CHANNEL_LABELS.telegram;

  return (
    `<b>📬 تنظیم کانال دریافت خبرنامه</b>\n\n` +
    `ایمیل ثبت‌شده: ${safeEmail}\n` +
    `وضعیت فعلی: <b>${currentLabel}</b>\n\n` +
    `از گزینه‌های زیر انتخاب کنید خبرنامه روزانه برایتان کجا ارسال شود:`
  );
}

function buildChannelConfirmationText(user: Pick<User, 'email' | 'delivery_channel'>): string {
  const channel = user.delivery_channel;
  const safeEmail = escapeHtml(user.email);

  if (channel === 'telegram') {
    return (
      `✅ <b>کانال دریافت خبرنامه تغییر کرد</b>\n\n` +
      `وضعیت فعلی: <b>📱 فقط تلگرام</b>\n` +
      `از این پس خبرنامه روزانه فقط در همین چت تلگرام برایتان ارسال می‌شود.`
    );
  }

  if (channel === 'email') {
    return (
      `✅ <b>کانال دریافت خبرنامه تغییر کرد</b>\n\n` +
      `وضعیت فعلی: <b>📧 فقط ایمیل</b>\n` +
      `از این پس خبرنامه روزانه فقط به ایمیل <code>${safeEmail}</code> ارسال می‌شود.`
    );
  }

  return (
    `✅ <b>کانال دریافت خبرنامه تغییر کرد</b>\n\n` +
    `وضعیت فعلی: <b>📱📧 هر دو (تلگرام + ایمیل)</b>\n` +
    `از این پس خبرنامه روزانه هم در تلگرام و هم به ایمیل <code>${safeEmail}</code> ارسال می‌شود.`
  );
}

export function registerDeliveryChannelHandler<C extends Context = Context>(bot: Bot<C>): void {
  bot.hears(USER_BUTTONS.DELIVERY_CHANNEL, async (ctx) => {
    if (!ctx.from) {
      return;
    }

    const user = await findByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply('شما هنوز در ربات ثبت‌نام نکرده‌اید. لطفاً دستور /start را ارسال کنید.');
      return;
    }

    await ctx.reply(buildChannelMessage(user), {
      parse_mode: 'HTML',
      reply_markup: buildChannelInlineKeyboard(user.delivery_channel),
    });
  });

  bot.on('callback_query:data', async (ctx, next) => {
    const data = ctx.callbackQuery.data;
    if (!data.startsWith('channel:')) {
      return next();
    }

    if (!ctx.from) {
      return;
    }

    const selectedChannel = data.replace('channel:', '');
    if (!isDeliveryChannel(selectedChannel)) {
      await ctx.answerCallbackQuery({ text: 'گزینه نامعتبر است.', show_alert: true });
      return;
    }

    const existingUser = await findByTelegramId(ctx.from.id);
    if (!existingUser) {
      await ctx.answerCallbackQuery({ text: 'حساب کاربری پیدا نشد.', show_alert: true });
      return;
    }

    if (existingUser.delivery_channel === selectedChannel) {
      await ctx.answerCallbackQuery({
        text: `هم‌اکنون روی «${CHANNEL_LABELS[selectedChannel]}» تنظیم است`,
      });
      return;
    }

    const updatedUser = await updateDeliveryChannel(ctx.from.id, selectedChannel);
    if (!updatedUser) {
      await ctx.answerCallbackQuery({ text: 'خطا در به‌روزرسانی تنظیمات.', show_alert: true });
      return;
    }

    await ctx.editMessageText(buildChannelMessage(updatedUser), {
      parse_mode: 'HTML',
      reply_markup: buildChannelInlineKeyboard(updatedUser.delivery_channel),
    });

    await ctx.answerCallbackQuery({
      text: `✅ روی «${CHANNEL_LABELS[updatedUser.delivery_channel]}» تنظیم شد`,
    });

    await ctx.reply(buildChannelConfirmationText(updatedUser), {
      parse_mode: 'HTML',
    });
  });
}
