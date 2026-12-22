import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { type Bot, type Context, webhookCallback } from 'grammy';
import { env } from '../config/env.js';
import { ErrorSeverity, reportError } from '../services/error.service.js';
import { isAuthorized } from './auth.middleware.js';
import { handleRequest } from './routes.js';

export function startInternalApiServer<C extends Context = Context>(bot: Bot<C>): http.Server {
  const handleWebhook = env.webhook.url
    ? webhookCallback(bot, 'http', {
        secretToken: env.webhook.secret || undefined,
        onTimeout: 'return',
        timeoutMilliseconds: 25000,
      })
    : null;

  const onRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const pathname = req.url?.split('?')[0];

    if (handleWebhook && req.method === 'POST' && pathname === '/webhook') {
      try {
        await handleWebhook(req, res);
      } catch (err: unknown) {
        await reportError({
          context: 'api.webhook',
          error: err,
          severity: ErrorSeverity.ERROR,
        });
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Webhook processing failed' }));
        }
      }
      return;
    }

    if (pathname !== '/health' && !isAuthorized(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }

    await handleRequest(req, res, bot);
  };

  const server = http.createServer((req, res) => {
    void onRequest(req, res).catch((err: unknown) => {
      void reportError({
        context: 'api.server.unhandled',
        error: err,
        severity: ErrorSeverity.CRITICAL,
        meta: { method: req.method, url: req.url },
      });
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      }
    });
  });

  server.listen(env.api.port, () => {
    console.log(`🔌 Internal API server listening on port ${env.api.port}`);
  });

  return server;
}
