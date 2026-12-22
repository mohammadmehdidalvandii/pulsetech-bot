import { type Bot, type Context, InlineKeyboard } from 'grammy';
import { logEvent } from '../../repositories/event.repo.js';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { deliverNewsletterToUser } from '../../services/delivery.service.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { CATEGORY_KEYS, type CategoryKey } from '../../types/index.js';
import { getErrorMessage } from '../../utils/error.js';
import { buildUserKeyboard } from '../keyboards/user.keyboard.js';
import { formatReferralRewardNotification, getConsentMessage, MESSAGES } from '../messages.js';
import {
  buildCategoriesInlineKeyboard,
  buildCategoriesMessage,
  CATEGORY_OPTIONS,
  isAllowedCategory,
  normalizeCategories,
} from './categories.js';
import {
  buildChannelInlineKeyboard,
  buildChannelMessage,
  CHANNEL_LABELS,
  isDeliveryChannel,
} from './deliveryChannel.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type PendingRegistrationState =
  | { step: 'AWAITING_EMAIL'; referralCode?: string }
  | { step: 'AWAITING_CONSENT'; email: string; referralCode?: string }
  | { step: 'ONBOARDING_CATEGORIES' }
  | { step: 'ONBOARDING_CHANNEL' };

export type PendingRegistrationMap = Map<number, PendingRegistrationState>;

type AnswerCallbackOptions = Parameters<Context['answerCallbackQuery']>[0];

async function safeAnswerCallback(ctx: Context, options?: AnswerCallbackOptions): Promise<void> {
  try {
    await ctx.answerCallbackQuery(options);
  } catch (err: unknown) {
    const message = getErrorMessage(err);
    if (!message.includes('query is too old')) {
      console.warn('⚠️ answerCallbackQuery warning:', message);
    }
  }
}

export function registerRegistrationHandler<C extends Context = Context>(
  bot: Bot<C>,
  pendingRegistrations: PendingRegistrationMap,
): void {
  bot.on('message:text', async (ctx, next) => {
    if (!ctx.from) {
      return next();
    }

    const telegramId = ctx.from.id;
    const text = ctx.message.text.trim();

    if (text.startsWith('/')) {
      return next();
    }

    const state = pendingRegistrations.get(telegramId);

    if (state?.step === 'ONBOARDING_CATEGORIES' || state?.step === 'ONBOARDING_CHANNEL') {
      return ctx.reply('لطفاً ابتدا تنظیمات خبرنامه را از طریق دکمه‌های پیام بالا تکمیل کنید ☝️');
    }

    if (!state || state.step !== 'AWAITING_EMAIL') {
      const existingUser = await userRepo.findByTelegramId(telegramId).catch(() => null);
      if (existingUser) {
        return ctx.reply('لطفاً از دکمه‌های منوی پایین صفحه استفاده کنید 👇', {
          reply_markup: buildUserKeyboard(existingUser.status === 'active'),
        });
      }
      return next();
    }

    const normalizedEmail = text.toLowerCase();

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return ctx.reply(MESSAGES.INVALID_EMAIL, { parse_mode: 'HTML' });
    }

    try {
      const emailTaken = await userRepo.existsByEmail(normalizedEmail);
      if (emailTaken) {
        return ctx.reply(MESSAGES.EMAIL_ALREADY_EXISTS, { parse_mode: 'HTML' });
      }

      pendingRegistrations.set(telegramId, {
        step: 'AWAITING_CONSENT',
        email: normalizedEmail,
        ...(state.referralCode ? { referralCode: state.referralCode } : {}),
      });

      const keyboard = new InlineKeyboard()
        .text('✅ موافقم و تایید می‌کنم', 'consent:accept')
        .row()
        .text('❌ انصراف و رد کردن', 'consent:decline');

      return ctx.reply(getConsentMessage(normalizedEmail), {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.registration.email_validation',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: telegramId,
        },
      });
      return ctx.reply('⚠️ خطایی در بررسی ایمیل رخ داد. لطفاً دوباره تلاش کنید.');
    }
  });

  bot.callbackQuery('consent:accept', async (ctx) => {
    if (!ctx.from) {
      return;
    }

    const telegramId = ctx.from.id;
    const state = pendingRegistrations.get(telegramId);

    if (!state || state.step !== 'AWAITING_CONSENT') {
      await safeAnswerCallback(ctx, {
        text: 'این درخواست منقضی شده است. لطفاً /start را بزنید.',
        show_alert: true,
      });
      return;
    }

    await safeAnswerCallback(ctx, { text: 'ایمیل ثبت شد! در حال آماده‌سازی تنظیمات...' });

    try {
      const newUser = await userRepo.createUser({
        telegramId,
        username: ctx.from.username,
        email: state.email,
      });

      await logEvent('user_registered', {
        user_id: newUser.id,
        telegram_id: telegramId,
      });

      if (state.referralCode) {
        try {
          const referralResult = await userRepo.applyReferral(telegramId, state.referralCode);
          if (referralResult.applied && referralResult.inviterTelegramId) {
            await logEvent('referral_rewarded', {
              inviter_telegram_id: referralResult.inviterTelegramId,
              invitee_telegram_id: String(telegramId),
              referral_code: state.referralCode,
            });

            await bot.api
              .sendMessage(
                referralResult.inviterTelegramId,
                formatReferralRewardNotification(referralResult.inviterStarsBalance ?? 1),
                { parse_mode: 'HTML' },
              )
              .catch((notifyErr: unknown) => {
                console.warn(
                  '⚠️ Failed to send referral reward notification:',
                  getErrorMessage(notifyErr),
                );
              });
          }
        } catch (refErr: unknown) {
          console.warn('⚠️ Referral application skipped:', getErrorMessage(refErr));
        }
      }

      await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});

      const initialCategories = normalizeCategories(newUser.subscribed_categories);
      pendingRegistrations.set(telegramId, { step: 'ONBOARDING_CATEGORIES' });

      await ctx.reply(buildCategoriesMessage(initialCategories, true), {
        parse_mode: 'HTML',
        reply_markup: buildCategoriesInlineKeyboard(initialCategories, true),
      });
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.registration.consent_accept',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: telegramId,
        },
      });
      await ctx.reply('⚠️ خطایی در ثبت اطلاعات رخ داد. لطفاً دوباره تلاش کنید.');
    }
  });

  bot.callbackQuery('consent:decline', async (ctx) => {
    if (!ctx.from) {
      return;
    }

    const telegramId = ctx.from.id;
    pendingRegistrations.delete(telegramId);

    await safeAnswerCallback(ctx, { text: 'ثبت‌نام لغو شد.' });
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
    return ctx.reply(MESSAGES.CONSENT_DECLINED, {
      parse_mode: 'HTML',
      reply_markup: { remove_keyboard: true },
    });
  });

  // Step 1 of 2: configure categories during onboarding
  bot.on('callback_query:data', async (ctx, next) => {
    const data = ctx.callbackQuery.data;
    if (!data.startsWith('onb_cat_')) {
      return next();
    }

    if (!ctx.from) {
      return;
    }

    const telegramId = ctx.from.id;
    const existingUser = await userRepo.findByTelegramId(telegramId);
    if (!existingUser) {
      await safeAnswerCallback(ctx, {
        text: 'حساب کاربری پیدا نشد. لطفاً /start را بزنید.',
        show_alert: true,
      });
      return;
    }

    const currentSelected = normalizeCategories(existingUser.subscribed_categories);

    if (data.startsWith('onb_cat_toggle:')) {
      const targetKey = data.replace('onb_cat_toggle:', '');

      if (!isAllowedCategory(targetKey)) {
        await safeAnswerCallback(ctx, { text: 'دسته‌بندی نامعتبر است.', show_alert: true });
        return;
      }

      const targetOption = CATEGORY_OPTIONS.find((c) => c.key === targetKey);
      if (!targetOption) {
        await safeAnswerCallback(ctx, { text: 'دسته‌بندی نامعتبر است.', show_alert: true });
        return;
      }

      let nextSelected: CategoryKey[];
      let actionFeedback: string;

      if (currentSelected.includes(targetKey)) {
        if (currentSelected.length === 1) {
          await safeAnswerCallback(ctx, {
            text: '⚠️ حداقل یک دسته‌بندی باید فعال بماند.',
            show_alert: false,
          });
          return;
        }
        nextSelected = currentSelected.filter((k: CategoryKey) => k !== targetKey);
        actionFeedback = `❌ «${targetOption.label}» حذف شد`;
      } else {
        nextSelected = [...currentSelected, targetKey];
        actionFeedback = `✅ «${targetOption.label}» اضافه شد`;
      }

      const updatedUser = await userRepo.updateSubscribedCategories(telegramId, nextSelected);
      const savedCategories = normalizeCategories(updatedUser?.subscribed_categories);

      await ctx.editMessageText(buildCategoriesMessage(savedCategories, true), {
        parse_mode: 'HTML',
        reply_markup: buildCategoriesInlineKeyboard(savedCategories, true),
      });

      await safeAnswerCallback(ctx, { text: actionFeedback });
      return;
    }

    if (data === 'onb_cat_all') {
      if (currentSelected.length === CATEGORY_KEYS.length) {
        await safeAnswerCallback(ctx, { text: 'همه دسته‌بندی‌ها از قبل فعال هستند ✅' });
        return;
      }

      const updatedUser = await userRepo.updateSubscribedCategories(telegramId, CATEGORY_KEYS);
      const savedCategories = normalizeCategories(updatedUser?.subscribed_categories);

      await ctx.editMessageText(buildCategoriesMessage(savedCategories, true), {
        parse_mode: 'HTML',
        reply_markup: buildCategoriesInlineKeyboard(savedCategories, true),
      });

      await safeAnswerCallback(ctx, { text: 'همه ۶ دسته‌بندی فعال شدند ✅' });
      return;
    }

    if (data === 'onb_cat_next') {
      pendingRegistrations.set(telegramId, { step: 'ONBOARDING_CHANNEL' });

      await safeAnswerCallback(ctx, { text: 'دسته‌بندی‌ها ثبت شد ✔️' });

      await ctx.editMessageText(buildChannelMessage(existingUser, true), {
        parse_mode: 'HTML',
        reply_markup: buildChannelInlineKeyboard(existingUser.delivery_channel, true),
      });
      return;
    }

    return next();
  });

  // Step 2 of 2: configure delivery channel during onboarding and complete setup
  bot.on('callback_query:data', async (ctx, next) => {
    const data = ctx.callbackQuery.data;
    if (!data.startsWith('onb_channel:')) {
      return next();
    }

    if (!ctx.from) {
      return;
    }

    const selectedChannel = data.replace('onb_channel:', '');
    if (!isDeliveryChannel(selectedChannel)) {
      await safeAnswerCallback(ctx, { text: 'گزینه نامعتبر است.', show_alert: true });
      return;
    }

    const telegramId = ctx.from.id;
    const channelUpdated = await userRepo.updateDeliveryChannel(telegramId, selectedChannel);
    const fullUser = channelUpdated ? await userRepo.findByTelegramId(telegramId) : null;

    if (!fullUser) {
      await safeAnswerCallback(ctx, { text: 'حساب کاربری پیدا نشد.', show_alert: true });
      return;
    }

    pendingRegistrations.delete(telegramId);

    await safeAnswerCallback(ctx, {
      text: `✅ کانال دریافت روی «${CHANNEL_LABELS[selectedChannel]}» تنظیم شد`,
    });

    await ctx.editMessageText(
      `✅ <b>تنظیمات خبرنامه با موفقیت ثبت شد</b>\n\n` +
        `کانال دریافت انتخابی: <b>${CHANNEL_LABELS[selectedChannel]}</b>`,
      { parse_mode: 'HTML' },
    );

    try {
      const latestNewsletter = await newsletterRepo.findLatest();

      if (!latestNewsletter) {
        await ctx.reply(MESSAGES.REGISTRATION_SUCCESS_NO_NEWS, {
          parse_mode: 'HTML',
          reply_markup: buildUserKeyboard(true),
        });
        return;
      }

      await ctx.reply(MESSAGES.REGISTRATION_SUCCESS_WITH_NEWS, {
        parse_mode: 'HTML',
        reply_markup: buildUserKeyboard(true),
      });
      await deliverNewsletterToUser(bot as unknown as Bot, fullUser, latestNewsletter);
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.registration.onboarding_complete',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          user_id: fullUser.id,
          telegram_id: telegramId,
        },
      });
      await ctx.reply('⚠️ ثبت‌نام شما انجام شد اما در ارسال اولیه خبرنامه خطایی رخ داد.');
    }
  });
}
