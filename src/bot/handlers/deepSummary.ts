import type { Bot, Context } from 'grammy';
import * as articleRepo from '../../repositories/article.repo.js';
import { logEvent } from '../../repositories/event.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { getOrGenerateDeepSummary } from '../../services/aiSummary.service.js';
import { ErrorSeverity, reportError } from '../../services/error.service.js';

function toPersianDigits(value: number | string): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(value).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

function buildDeepSummaryFooter(articleUrl: string, credit: userRepo.SummaryCreditResult): string {
  const sourceLabel =
    credit.source === 'daily' ? 'سهمیه رایگان روزانه' : '۱ ستاره ⭐ از موجودی شما';

  const sourceLine = articleUrl.startsWith('http')
    ? `🔗 <a href="${articleUrl}">مطالعه اصل خبر</a>\n\n`
    : '';

  return (
    `\n\n${sourceLine}` +
    `──────────────\n` +
    `💳 مصرف: <b>${sourceLabel}</b>\n` +
    `📊 باقی‌مانده: <b>${toPersianDigits(credit.remainingDaily)}</b> سهمیه امروز | <b>${toPersianDigits(credit.starsBalance)} ⭐</b>`
  );
}

export async function executeDeepSummaryForUser(ctx: Context, articleId: number): Promise<void> {
  if (!ctx.from) {
    return;
  }

  if (!Number.isInteger(articleId) || articleId <= 0) {
    await ctx.reply('❌ شناسه خبر نامعتبر است.');
    return;
  }

  const telegramId = ctx.from.id;

  const user = await userRepo.findByTelegramId(telegramId);
  if (!user) {
    await ctx.reply('ℹ️ برای استفاده از خلاصه‌سازی هوشمند ابتدا با دستور /start ثبت‌نام کنید.');
    return;
  }

  const article = await articleRepo.findArticleById(articleId);
  if (!article) {
    await ctx.reply('⚠️ این خبر دیگر در آرشیو در دسترس نیست.');
    return;
  }

  const credit = await userRepo.consumeSummaryCredit(telegramId);

  if (!credit.allowed) {
    const botUsername = ctx.me?.username;
    const inviteLine = botUsername
      ? `\n\n🔗 لینک دعوت اختصاصی شما:\n<code>https://t.me/${botUsername}?start=ref_${user.referral_code}</code>`
      : `\n\nبرای دریافت لینک دعوت وارد بخش <b>«👤 پروفایل من»</b> شوید.`;

    await ctx.reply(
      `⚠️ <b>سهمیه تحلیل هوشمند امروز شما به پایان رسیده است</b>\n\n` +
        `شما روزانه <b>${toPersianDigits(user.summary_daily_limit)}</b> تحلیل عمیق رایگان دارید و موجودی ستاره‌های شما در حال حاضر <b>۰ ⭐</b> است.\n\n` +
        `💡 با دعوت هر دوست به <b>PulseTech</b>، بلافاصله <b>۱ ستاره ⭐</b> دریافت می‌کنید و می‌توانید تحلیل عمیق اخبار بیشتری را بخوانید.` +
        inviteLine,
      {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
      },
    );
    return;
  }

  const loadingMsg = await ctx.reply(
    `⏳ <b>در حال آماده‌سازی تحلیل عمیق خبر...</b>\n\n📰 <i>${article.title}</i>`,
    { parse_mode: 'HTML' },
  );

  try {
    const deepSummary = await getOrGenerateDeepSummary(article);

    await logEvent('deep_summary_viewed', {
      user_id: user.id,
      telegram_id: String(telegramId),
      article_id: article.id,
      credit_source: credit.source,
    });

    const finalText =
      `✨ <b>تحلیل عمیق هوشمند | PulseTech AI</b>\n` +
      `📰 <b>${article.title}</b>\n\n` +
      `${deepSummary}` +
      `${buildDeepSummaryFooter(article.url, credit)}`;

    await ctx.api.editMessageText(loadingMsg.chat.id, loadingMsg.message_id, finalText, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  } catch (webhookErr: unknown) {
    if (credit.source === 'daily' || credit.source === 'star') {
      await userRepo.refundSummaryCredit(telegramId, credit.source).catch(() => {});
    }

    await reportError({
      context: 'telegram.handler.deep_summary.n8n',
      error: webhookErr,
      severity: ErrorSeverity.ERROR,
      meta: {
        user_id: user.id,
        telegram_id: telegramId,
        article_id: article.id,
      },
    });

    await ctx.api
      .editMessageText(
        loadingMsg.chat.id,
        loadingMsg.message_id,
        '⚠️ متأسفانه در دریافت تحلیل هوشمند خطایی رخ داد. سهمیه یا ستاره شما کسر نشد؛ لطفاً کمی بعد دوباره تلاش کنید.',
      )
      .catch(() => {});
  }
}

export function registerDeepSummaryHandler<C extends Context = Context>(bot: Bot<C>): void {
  bot.on('callback_query:data', async (ctx, next) => {
    const data = ctx.callbackQuery.data;

    if (!data.startsWith('deep_summary:')) {
      return next();
    }

    const articleId = Number(data.replace('deep_summary:', ''));
    await ctx.answerCallbackQuery({ text: '✨ در حال دریافت تحلیل عمیق...' }).catch(() => {});

    try {
      await executeDeepSummaryForUser(ctx, articleId);
    } catch (err: unknown) {
      await reportError({
        context: 'telegram.handler.deep_summary.callback',
        error: err,
        severity: ErrorSeverity.ERROR,
        meta: {
          telegram_id: ctx.from?.id,
          article_id: articleId,
        },
      });
    }
  });
}
