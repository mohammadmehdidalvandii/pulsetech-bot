import { Bot, type Context } from 'grammy';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { env } from '../config/env.js';
import { ErrorSeverity, reportError } from '../services/error.service.js';
import { isNetworkError } from '../utils/telegramErrors.js';
import { registerAdminPanel } from './commands/admin.js';
import { registerBroadcastCommand } from './commands/broadcast.js';
import { registerHelpCommand } from './commands/help.js';
import { registerLatestNewsCommand } from './commands/latestNews.js';
import { registerPreviewCommand } from './commands/preview.js';
import { registerStartCommand } from './commands/start.js';
import { registerStatsCommand } from './commands/stats.js';
import { registerStatusCommand } from './commands/status.js';
import { registerStopCommand } from './commands/stop.js';
import { registerTestErrorCommand } from './commands/testError.js';
import { registerCategoriesHandler } from './handlers/categories.js';
import {
  type AdminReplyStateMap,
  type ContactStateMap,
  registerContactHandler,
} from './handlers/contact.js';
import { registerDeepSummaryHandler } from './handlers/deepSummary.js';
import { registerDeliveryChannelHandler } from './handlers/deliveryChannel.js';
import { registerDeliveryHourHandler } from './handlers/deliveryHour.js';
import {
  type PendingRegistrationMap,
  registerRegistrationHandler,
} from './handlers/registration.js';

function extractUserMeta(ctx?: Context): Record<string, unknown> {
  const from = ctx?.from;
  const fullName = [from?.first_name, from?.last_name].filter(Boolean).join(' ');

  return {
    update_id: ctx?.update?.update_id,
    chat_id: ctx?.chat?.id,
    telegram_id: from?.id,
    username: from?.username,
    full_name: fullName || undefined,
  };
}

function unwrapInnerError(err: unknown): unknown {
  if (typeof err === 'object' && err !== null && 'error' in err) {
    const candidate = (err as { error?: unknown }).error;
    return candidate ?? err;
  }
  return err;
}

export function createBot(): Bot {
  const proxyAgent = env.telegramProxyUrl ? new HttpsProxyAgent(env.telegramProxyUrl) : undefined;

  const bot = new Bot(env.botToken, {
    client: {
      apiRoot: env.telegramApiRoot,
      timeoutSeconds: 30,
      ...(proxyAgent ? { baseFetchConfig: { agent: proxyAgent } as Record<string, unknown> } : {}),
    },
  });

  const pendingRegistrations: PendingRegistrationMap = new Map();
  const contactStates: ContactStateMap = new Map();
  const adminReplyStates: AdminReplyStateMap = new Map();

  bot.use(async (ctx, next) => {
    try {
      await next();
    } catch (err: unknown) {
      const innerError = unwrapInnerError(err);

      await reportError({
        context: 'telegram.middleware',
        error: innerError,
        severity: isNetworkError(innerError) ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
        meta: extractUserMeta(ctx),
      });
    }
  });

  registerStartCommand(bot, pendingRegistrations);
  registerStopCommand(bot, pendingRegistrations);
  registerStatusCommand(bot);
  registerHelpCommand(bot);
  registerLatestNewsCommand(bot);
  registerTestErrorCommand(bot);
  registerBroadcastCommand(bot);
  registerStatsCommand(bot);
  registerPreviewCommand(bot);
  registerAdminPanel(bot);

  registerDeliveryChannelHandler(bot);
  registerDeliveryHourHandler(bot);
  registerCategoriesHandler(bot);
  registerDeepSummaryHandler(bot);
  registerContactHandler(bot, contactStates, adminReplyStates);
  registerRegistrationHandler(bot, pendingRegistrations);

  bot.catch(async (err) => {
    const innerError = err.error ?? err;

    await reportError({
      context: 'telegram.bot.catch',
      error: innerError,
      severity: isNetworkError(innerError) ? ErrorSeverity.WARN : ErrorSeverity.ERROR,
      meta: extractUserMeta(err.ctx),
    });
  });

  return bot;
}
