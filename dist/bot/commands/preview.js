import { HttpError } from 'grammy';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import { buildTelegramMessages } from '../../services/splitter.service.js';
import { reportError, ErrorSeverity } from '../../services/error.service.js';
import { isAdmin } from './stats.js';
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function isNetworkError(err) {
    return (err instanceof HttpError ||
        String(err?.message || '').includes('Network request for'));
}
async function replyWithRetry(ctx, text, extra = {}, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await ctx.reply(text, extra);
        }
        catch (err) {
            if (isNetworkError(err) && attempt < maxRetries) {
                await sleep(2000 * attempt);
                continue;
            }
            throw err;
        }
    }
}
export async function sendNewsletterPreview(ctx, rawArg = '') {
    if (!isAdmin(ctx))
        return;
    let currentChunk = 0;
    let totalChunks = 0;
    try {
        const cleanArg = String(rawArg || '').trim();
        let newsletter = null;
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
        }
        else {
            newsletter = await newsletterRepo.findLatest();
            if (!newsletter) {
                await replyWithRetry(ctx, '📭 هنوز هیچ خبرنامه‌ای در دیتابیس ثبت نشده است.');
                return;
            }
        }
        const messages = buildTelegramMessages(newsletter);
        totalChunks = messages.length;
        await replyWithRetry(ctx, `🧪 <b>پیش‌نمایش ادمین — خبرنامه #${newsletter.id}</b>\n` +
            `• تعداد کل خبرها: <b>${newsletter.items_count}</b>\n` +
            `• تعداد بخش‌های پیام تلگرام: <b>${messages.length}</b>`, { parse_mode: 'HTML' });
        for (let i = 0; i < messages.length; i++) {
            currentChunk = i + 1;
            if (i > 0)
                await sleep(1000);
            await replyWithRetry(ctx, messages[i], {
                parse_mode: 'HTML',
                link_preview_options: { is_disabled: true },
            });
        }
    }
    catch (err) {
        const causeMsg = err?.cause?.code || err?.cause?.message || err?.error?.code || 'unknown';
        await reportError({
            context: 'telegram.command.preview',
            error: err,
            severity: isNetworkError(err) ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
            meta: {
                chunk: `${currentChunk}/${totalChunks}`,
                cause: String(causeMsg),
            },
        });
        await ctx
            .reply(`⚠️ اختلال شبکه در ارسال بخش ${currentChunk} از ${totalChunks} (${causeMsg}). دوباره امتحان کن.`)
            .catch(() => { });
    }
}
export function registerPreviewCommand(bot) {
    bot.command('preview', (ctx) => sendNewsletterPreview(ctx, ctx.match));
}
