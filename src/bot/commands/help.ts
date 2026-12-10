import type { Bot, Context } from 'grammy';
import * as userRepo from '../../repositories/user.repo.js';
import { buildUserKeyboard, USER_BUTTONS } from '../keyboards/user.keyboard.js';
import { MESSAGES } from '../messages.js';

export function registerHelpCommand<C extends Context = Context>(bot: Bot<C>): void {
  async function handleHelp(ctx: C): Promise<void> {
    if (!ctx.from) {
      return;
    }

    const user = await userRepo.findByTelegramId(ctx.from.id).catch(() => null);

    await ctx.reply(MESSAGES.HELP, {
      parse_mode: 'HTML',
      ...(user ? { reply_markup: buildUserKeyboard(user.status === 'active') } : {}),
    });
  }

  bot.command('help', handleHelp);
  bot.hears(USER_BUTTONS.HELP, handleHelp);
}
