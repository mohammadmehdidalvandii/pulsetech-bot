import type { Bot, Context } from 'grammy';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';
import { buildTelegramMessages } from '../../services/splitter.service.js';
import type { Newsletter } from '../../types/index.js';
import { isNetworkError } from '../../utils/telegramErrors.js';
import { sleep } from '../../utils/time.js';
import { isAdmin } from '../middlewares/admin.js';

type ReplyExtra = Parameters<Context['reply']>[1];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractErrorCause(err: unknown): string {
  if (!isRecord(err)) {
    return 'unknown';
  }

  if (isRecord(err.cause)) {
    if (typeof err.cause.code === 'string' || typeof err.cause.code === 'number') {
      return String(err.cause.code);
    }
    if (typeof err.cause.message === 'string') {
      return err.cause.message;
    }
  }

  if (
    isRecord(err.error) &&
    (typeof err.error.code === 'string' || typeof err.error.code === 'number')
  ) {
    return String(err.error.code);
  }

  return 'unknown';
}

async function replyWithRetry(
  ctx: Context,
  text: string,
  extra: ReplyExtra = {},
  maxRetries = 3,
): Promise<Awaited<ReturnType<Context['reply']>> | undefined> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await ctx.reply(text, extra);
    } catch (err: unknown) {
      if (isNetworkError(err) && attempt < maxRetries) {
        await sleep(2000 * attempt);
        continue;
      }
      throw err;
    }
  }
  return undefined;
}

export async function sendNewsletterPreview(ctx: Context, rawArg = ''): Promise<void> {
  if (!isAdmin(ctx)) {
    return;
  }

  let currentChunk = 0;
  let totalChunks = 0;

  try {
    const cleanArg = String(rawArg ?? '').trim();
    let newsletter: Newsletter | null = null;

    if (cleanArg) {
      const newsletterId = Number(cleanArg);
      if (!newsletterId || Number.isNaN(newsletterId)) {
        await replyWithRetry(ctx, '⚠️ فرمت دستور صحیح نیست.\nمثال:\n/preview\n/preview 8');
        return;
      }
      newsletter = await newsletterRepo.findById(newsletterId);
      if (!newsletter) {
        await replyWithRetry(ctx, `❌ خبرنامه‌ای با شناسه #${newsletterId} پیدا نشد.`);
        return;
      }
    } else {
      newsletter = await newsletterRepo.findLatest();
      if (!newsletter) {
        await replyWithRetry(ctx, '📭 هنوز هیچ خبرنامه‌ای در دیتابیس ثبت نشده است.');
        return;
      }
    }

    const messages = buildTelegramMessages(newsletter);
    totalChunks = messages.length;

    await replyWithRetry(
      ctx,
      `🧪 <b>پیش‌نمایش ادمین — خبرنامه #${newsletter.id}</b>\n` +
        `• تعداد کل خبرها: <b>${newsletter.items_count}</b>\n` +
        `• تعداد بخش‌های پیام تلگرام: <b>${messages.length}</b>`,
      { parse_mode: 'HTML' },
    );

    for (let i = 0; i < messages.length; i++) {
      const message = messages[i];
      if (!message) {
        continue;
      }

      currentChunk = i + 1;
      if (i > 0) {
        await sleep(1000);
      }

      await replyWithRetry(ctx, message, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      });
    }
  } catch (err: unknown) {
    const causeMsg = extractErrorCause(err);
    await reportError({
      context: 'telegram.command.preview',
      error: err,
      severity: isNetworkError(err) ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
      meta: {
        chunk: `${currentChunk}/${totalChunks}`,
        cause: causeMsg,
      },
    });
    await ctx
      .reply(
        `⚠️ اختلال شبکه در ارسال بخش ${currentChunk} از ${totalChunks} (${causeMsg}). دوباره امتحان کن.`,
      )
      .catch(() => {});
  }
}

export function registerPreviewCommand<C extends Context = Context>(bot: Bot<C>): void {
  bot.command('preview', (ctx) => sendNewsletterPreview(ctx, ctx.match));
}
