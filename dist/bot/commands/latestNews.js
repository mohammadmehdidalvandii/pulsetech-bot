import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import * as userRepo from '../../repositories/user.repo.js';
import { deliverNewsletterToUser } from '../../services/delivery.service.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { MESSAGES } from '../messages.js';
function getErrorMessage(err) {
    return err instanceof Error ? err.message : String(err);
}
export function registerLatestNewsCommand(bot) {
    async function handleLatestNews(ctx) {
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
            const latestNewsletter = await newsletterRepo.findLatest();
            if (!latestNewsletter) {
                await ctx.reply('ℹ️ هنوز خبرنامه‌ای در سیستم منتشر نشده است.', {
                    reply_markup: buildUserKeyboard(user.status === 'active'),
                });
                return;
            }
            const result = await deliverNewsletterToUser(bot, user, latestNewsletter, {
                force: true,
            });
            if (result.outcome === 'sent' || result.outcome === 'blocked') {
                return;
            }
            await ctx.reply('⚠️ ارسال خبرنامه با مشکل مواجه شد. لطفاً کمی بعد دوباره تلاش کنید.');
        }
        catch (err) {
            console.error('❌ Error in latest news handler:', getErrorMessage(err));
            await ctx.reply('⚠️ دریافت خبرنامه با خطا مواجه شد. لطفاً دوباره تلاش کنید.');
        }
    }
    bot.command('latest', handleLatestNews);
    bot.hears(USER_BUTTONS.LATEST_NEWS, handleLatestNews);
}
