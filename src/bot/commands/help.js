import * as userRepo from '../../repositories/user.repo.js';
import { MESSAGES } from '../messages.js';
import { USER_BUTTONS, buildUserKeyboard } from '../keyboards/user.keyboard.js';

export function registerHelpCommand(bot) {
  async function handleHelp(ctx) {
    const user = await userRepo.findByTelegramId(ctx.from.id).catch(() => null);

    return ctx.reply(MESSAGES.HELP, {
      parse_mode: 'HTML',
      ...(user ? { reply_markup: buildUserKeyboard(user.status === 'active') } : {}),
    });
  }

  bot.command('help', handleHelp);
  bot.hears(USER_BUTTONS.HELP, handleHelp);
}