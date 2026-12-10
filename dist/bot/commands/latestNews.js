import * as userRepo from '../../repositories/user.repo.js';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import { deliverNewsletterToUser } from '../../services/delivery.service.js';
import { MESSAGES } from '../messages.js';
import { USER_BUTTONS, buildUserKeyboard } from '../keyboards/user.keyboard.js';
export function registerLatestNewsCommand(bot) {
    async function handleLatestNews(ctx) {
        try {
            const user = await userRepo.findByTelegramId(ctx.from.id);
            if (!user) {
                return ctx.reply(MESSAGES.STATUS_NOT_FOUND, {
                    parse_mode: 'HTML',
                    reply_markup: { remove_keyboard: true },
                });
            }
            const latestNewsletter = await newsletterRepo.findLatest();
            if (!latestNewsletter) {
                return ctx.reply('ℹ️ هنوز خبرنامه‌ای در سیستم منتشر نشده است.', {
                    reply_markup: buildUserKeyboard(user.status === 'active'),
                });
            }
            const result = await deliverNewsletterToUser(bot, user, latestNewsletter, { force: true });
            if (result.outcome === 'sent') {
                return;
            }
            if (result.outcome === 'blocked') {
                return;
            }
            return ctx.reply('⚠️ ارسال خبرنامه با مشکل مواجه شد. لطفاً کمی بعد دوباره تلاش کنید.');
        }
        catch (err) {
            console.error('❌ Error in latest news handler:', err.message);
            return ctx.reply('⚠️ دریافت خبرنامه با خطا مواجه شد. لطفاً دوباره تلاش کنید.');
        }
    }
    bot.hears(USER_BUTTONS.LATEST_NEWS, handleLatestNews);
}
