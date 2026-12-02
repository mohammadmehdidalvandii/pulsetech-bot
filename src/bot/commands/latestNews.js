import * as userRepo from '../../repositories/user.repo.js';
import * as newsletterRepo from '../../repositories/newsletter.repo.js';
import { deliverNewsletterToUser } from '../../services/delivery.service.js';
import { MESSAGES } from '../messages.js';
import { USER_BUTTONS, buildUserKeyboard } from '../keyboards/user.keyboard.js';

export function registerLatestNewsCommand(bot) {
  async function handleLatestNews(ctx) {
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

    await deliverNewsletterToUser(bot, user, latestNewsletter);
  }

  bot.command('latest', handleLatestNews);
  bot.hears(USER_BUTTONS.LATEST_NEWS, handleLatestNews);
}