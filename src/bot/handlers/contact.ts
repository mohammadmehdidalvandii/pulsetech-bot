import { type Bot, type Context, InlineKeyboard } from 'grammy';
import { env } from '../../config/env.js';
import * as messageRepo from '../../repositories/message.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { escapeHtml } from '../../utils/html.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { isAdmin } from '../middlewares/admin.js';

export type ContactStateMap = Map<number, boolean>;
export type AdminReplyStateMap = Map<number, number>;

export function registerContactHandler<C extends Context = Context>(
  bot: Bot<C>,
  contactStates: ContactStateMap,
  adminReplyStates: AdminReplyStateMap,
): void {
  // شروع ارسال پیام توسط کاربر
  bot.hears(USER_BUTTONS.CONTACT_ADMIN, async (ctx) => {
    if (!ctx.from) {
      return;
    }

    const user = await userRepo.findByTelegramId(ctx.from.id);

    if (!user) {
      return ctx.reply('برای استفاده از این قابلیت ابتدا باید ثبت‌نام کنید.');
    }

    contactStates.set(ctx.from.id, true);

    return ctx.reply(
      '✉️ لطفاً پیام خود را به صورت متنی ارسال کنید.\n\nبرای لغو، /cancel را بفرستید.',
    );
  });

  bot.command('cancel', async (ctx) => {
    if (!ctx.from) {
      return;
    }

    const telegramId = ctx.from.id;

    const cancelledContact = contactStates.delete(telegramId);
    const cancelledReply = adminReplyStates.delete(telegramId);

    if (!cancelledContact && !cancelledReply) {
      return;
    }

    return ctx.reply('✅ عملیات لغو شد.');
  });

  bot.callbackQuery(/^support:reply:(\d+)$/, async (ctx) => {
    if (!ctx.from) {
      return;
    }

    if (!isAdmin(ctx)) {
      return ctx.answerCallbackQuery({
        text: 'شما اجازه انجام این عملیات را ندارید.',
        show_alert: true,
      });
    }

    const messageId = Number(ctx.match[1]);

    try {
      const request = await messageRepo.findMessageById(messageId);

      if (!request) {
        return ctx.answerCallbackQuery({
          text: 'درخواست موردنظر پیدا نشد.',
          show_alert: true,
        });
      }

      if (request.status !== 'open') {
        return ctx.answerCallbackQuery({
          text: 'این درخواست قبلاً پاسخ داده شده است.',
          show_alert: true,
        });
      }

      adminReplyStates.set(ctx.from.id, messageId);

      await ctx.answerCallbackQuery();

      const username = request.username ? `@${escapeHtml(request.username)}` : 'ندارد';

      const replyMessage =
        `✉️ <b>پاسخ به درخواست پشتیبانی</b>\n\n` +
        `🔖 شماره درخواست: <code>${request.id}</code>\n\n` +
        `👤 <b>اطلاعات کاربر</b>\n` +
        `🆔 Telegram ID: <code>${request.telegram_id}</code>\n` +
        `👤 Username: ${username}\n` +
        `📧 Email: ${escapeHtml(request.email)}\n\n` +
        `💬 <b>متن درخواست:</b>\n${escapeHtml(request.message)}\n\n` +
        `لطفاً متن پاسخ خود را ارسال کنید.\n\n` +
        `برای لغو، /cancel را بفرستید.`;

      return ctx.reply(replyMessage, {
        parse_mode: 'HTML',
      });
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.contact.open_reply',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          message_id: messageId,
          telegram_id: ctx.from.id,
        },
      });

      return ctx.answerCallbackQuery({
        text: 'خطا در دریافت درخواست.',
        show_alert: true,
      });
    }
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.from) {
      return next();
    }

    const telegramId = ctx.from.id;
    const messageId = adminReplyStates.get(telegramId);

    if (messageId === undefined) {
      return next();
    }

    if (!isAdmin(ctx)) {
      adminReplyStates.delete(telegramId);
      return next();
    }

    const reply = ctx.message.text.trim();

    if (reply.startsWith('/')) {
      return next();
    }

    if (!reply) {
      return ctx.reply('لطفاً متن پاسخ را وارد کنید.');
    }

    try {
      const request = await messageRepo.findMessageById(messageId);

      if (!request || request.status !== 'open') {
        adminReplyStates.delete(telegramId);

        return ctx.reply('⚠️ این درخواست دیگر قابل پاسخ‌گویی نیست.');
      }

      await bot.api.sendMessage(request.telegram_id, reply);

      const answered = await messageRepo.answerMessage(messageId, reply);

      adminReplyStates.delete(telegramId);

      if (!answered) {
        return ctx.reply(
          '⚠️ پیام ارسال شد، اما ثبت پاسخ در دیتابیس انجام نشد. وضعیت درخواست را بررسی کنید.',
        );
      }

      return ctx.reply(
        `✅ پاسخ با موفقیت برای کاربر ارسال شد.\nدرخواست شماره ${messageId} بسته شد.`,
      );
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.contact.admin_reply',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          message_id: messageId,
          telegram_id: telegramId,
        },
      });

      return ctx.reply(
        '⚠️ ارسال پاسخ با مشکل مواجه شد. درخواست همچنان در حالت انتظار است. لطفاً وضعیت ارسال را بررسی کنید.',
      );
    }
  });

  bot.on('message:text', async (ctx, next) => {
    if (!ctx.from) {
      return next();
    }

    const telegramId = ctx.from.id;

    if (!contactStates.has(telegramId)) {
      return next();
    }

    const message = ctx.message.text.trim();

    if (message.startsWith('/')) {
      return next();
    }

    if (!message) {
      return ctx.reply('لطفاً یک پیام متنی معتبر ارسال کنید.');
    }

    try {
      const user = await userRepo.findByTelegramId(telegramId);

      if (!user) {
        contactStates.delete(telegramId);
        return ctx.reply('کاربر ثبت‌شده‌ای پیدا نشد.');
      }

      if (!env.adminTelegramId) {
        return ctx.reply('⚠️ امکان ارسال پیام به پشتیبانی در حال حاضر وجود ندارد.');
      }

      const savedMessage = await messageRepo.createMessage(user.id, message);

      const username = user.username ? `@${escapeHtml(user.username)}` : 'ندارد';

      const adminMessage =
        `📩 <b>پیام جدید از کاربر</b>\n\n` +
        `🆔 Telegram ID: <code>${user.telegram_id}</code>\n` +
        `👤 Username: ${username}\n` +
        `📧 Email: ${escapeHtml(user.email)}\n\n` +
        `💬 <b>متن پیام:</b>\n${escapeHtml(message)}\n\n` +
        `🔖 شماره درخواست: <code>${savedMessage.id}</code>`;

      const keyboard = new InlineKeyboard().text(
        '✉️ پاسخ به کاربر',
        `support:reply:${savedMessage.id}`,
      );

      await bot.api.sendMessage(env.adminTelegramId, adminMessage, {
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });

      contactStates.delete(telegramId);

      return ctx.reply(
        '✅ پیام شما با موفقیت برای پشتیبانی ارسال شد. پس از بررسی، پاسخ دریافت خواهید کرد.',
        {
          reply_markup: buildUserKeyboard(user.status === 'active'),
        },
      );
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.contact.user_message',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: telegramId,
        },
      });

      return ctx.reply('⚠️ هنگام ارسال پیام مشکلی رخ داد. لطفاً دوباره تلاش کنید.');
    }
  });
}
