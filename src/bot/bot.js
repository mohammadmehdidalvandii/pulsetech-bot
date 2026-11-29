import { Bot, HttpError } from 'grammy';
import { env } from '../config/env.js';
import { reportError, ErrorSeverity } from '../services/error.service.js';
import { registerStartCommand } from './commands/start.js';
import { registerStopCommand } from './commands/stop.js';
import { registerStatusCommand } from './commands/status.js';
import { registerHelpCommand } from './commands/help.js';
import { registerTestErrorCommand } from './commands/testError.js';
import { registerBroadcastCommand } from './commands/broadcast.js';
import { registerStatsCommand } from './commands/stats.js';
import { registerPreviewCommand } from './commands/preview.js';
import { registerRegistrationHandler } from './handlers/registration.js';

export function createBot() {
  const bot = new Bot(env.botToken, {
    client: {
      apiRoot: env.telegramApiRoot,
      timeoutSeconds: 30,
    },
  });
  const pendingRegistrations = new Map();

  // Catch transient network/proxy errors inside middleware so they never leak to unhandledRejection
  bot.use(async (ctx, next) => {
    try {
      await next();
    } catch (err) {
      const innerError = err?.error || err;
      const isNetworkError =
        innerError instanceof HttpError ||
        String(innerError?.message || '').includes('Network request for');

      await reportError({
        context: 'telegram.middleware',
        error: innerError,
        severity: isNetworkError ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
        meta: {
          update_id: ctx.update?.update_id,
          chat_id: ctx.chat?.id,
        },
      });
    }
  });

  registerStartCommand(bot, pendingRegistrations);
  registerStopCommand(bot, pendingRegistrations);
  registerStatusCommand(bot);
  registerHelpCommand(bot);
  registerTestErrorCommand(bot);
  registerBroadcastCommand(bot);
  registerStatsCommand(bot);
  registerPreviewCommand(bot);
  registerRegistrationHandler(bot, pendingRegistrations);

  bot.catch(async (err) => {
    const innerError = err.error || err;
    const isNetworkError =
      innerError instanceof HttpError ||
      String(innerError?.message || '').includes('Network request for');

    await reportError({
      context: 'telegram.bot.catch',
      error: innerError,
      severity: isNetworkError ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
      meta: {
        update_id: err.ctx?.update?.update_id,
        chat_id: err.ctx?.chat?.id,
      },
    });
  });

  return bot;
}