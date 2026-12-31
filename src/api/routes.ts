import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Bot, Context } from 'grammy';
import * as newsletterRepo from '../repositories/newsletter.repo.js';
import { sendBroadcastReportToAdmin } from '../services/adminReport.service.js';
import { broadcastNewsletter, broadcastNoNews } from '../services/broadcast.service.js';
import { ErrorSeverity, reportError } from '../services/error.service.js';
import { getErrorMessage } from '../utils/error.js';

let activeBroadcastNewsletterId: number | null = null;

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk: Buffer | string) => {
      raw += String(chunk);
      if (raw.length > 1e6) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(new Error('JSON body must be an object'));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function parseOptionalHour(rawHour: unknown): number | undefined {
  if (rawHour === undefined || rawHour === null || rawHour === '') {
    return undefined;
  }

  const parsed = Number(rawHour);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 23) {
    throw new Error('hour must be an integer between 0 and 23');
  }

  return parsed;
}

export async function handleRequest<C extends Context = Context>(
  req: IncomingMessage,
  res: ServerResponse,
  bot: Bot<C>,
): Promise<void> {
  const { method, url } = req;

  if (method === 'GET' && url === '/health') {
    sendJson(res, 200, { status: 'ok' });
    return;
  }

  if (method === 'POST' && url === '/internal/broadcast') {
    try {
      const body = await readJsonBody(req);

      let targetHour: number | undefined;
      try {
        targetHour = parseOptionalHour(body.hour);
      } catch (validationErr: unknown) {
        sendJson(res, 400, { success: false, error: getErrorMessage(validationErr) });
        return;
      }

      let newsletterId: number | undefined;
      if (
        body.newsletter_id !== undefined &&
        body.newsletter_id !== null &&
        body.newsletter_id !== ''
      ) {
        const parsedId = Number(body.newsletter_id);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
          sendJson(res, 400, { success: false, error: 'newsletter_id must be a positive integer' });
          return;
        }
        newsletterId = parsedId;
      }

      if (newsletterId === undefined) {
        if (targetHour === undefined) {
          sendJson(res, 400, {
            success: false,
            error: 'Either newsletter_id or hour (0-23) is required',
          });
          return;
        }

        const todayNewsletter = await newsletterRepo.findLatestToday();
        if (!todayNewsletter) {
          sendJson(res, 200, {
            success: true,
            skipped: true,
            hour: targetHour,
            message: 'No newsletter published today to broadcast',
          });
          return;
        }

        newsletterId = todayNewsletter.id;
      }

      if (activeBroadcastNewsletterId !== null) {
        sendJson(res, 409, {
          success: false,
          error: `Broadcast for newsletter #${activeBroadcastNewsletterId} is already in progress`,
        });
        return;
      }

      activeBroadcastNewsletterId = newsletterId;

      sendJson(res, 202, {
        success: true,
        accepted: true,
        newsletter_id: newsletterId,
        ...(targetHour !== undefined ? { hour: targetHour } : {}),
        message: 'Broadcast queued and running in background',
      });

      void broadcastNewsletter(bot as unknown as Bot, newsletterId, { hour: targetHour })
        .then(async (stats) => {
          console.log(
            `✅ Background broadcast #${newsletterId} (hour=${targetHour ?? 'all'}) completed:`,
            stats,
          );

          try {
            await sendBroadcastReportToAdmin(bot as unknown as Bot, stats);
          } catch (reportErr: unknown) {
            await reportError({
              context: 'api.internal.broadcast.adminReport',
              error: reportErr,
              severity: ErrorSeverity.WARN,
              meta: { newsletterId, targetHour },
            });
          }
        })
        .catch(async (err: unknown) => {
          await reportError({
            context: 'api.internal.broadcast.background',
            error: err,
            severity: ErrorSeverity.CRITICAL,
            meta: { newsletterId, targetHour },
          });
        })
        .finally(() => {
          activeBroadcastNewsletterId = null;
        });

      return;
    } catch (err: unknown) {
      await reportError({
        context: 'api.internal.broadcast',
        error: err,
        severity: ErrorSeverity.CRITICAL,
      });
      sendJson(res, 500, { success: false, error: getErrorMessage(err) });
      return;
    }
  }

  if (method === 'POST' && url === '/internal/no-news') {
    try {
      const body = await readJsonBody(req);

      let targetHour: number | undefined;
      try {
        targetHour = parseOptionalHour(body.hour);
      } catch (validationErr: unknown) {
        sendJson(res, 400, { success: false, error: getErrorMessage(validationErr) });
        return;
      }

      const todayNewsletter = await newsletterRepo.findLatestToday();
      if (todayNewsletter) {
        sendJson(res, 200, {
          success: true,
          skipped: true,
          newsletter_id: todayNewsletter.id,
          message: 'Newsletter already published today; skipping no-news broadcast',
        });
        return;
      }

      sendJson(res, 202, {
        success: true,
        accepted: true,
        ...(targetHour !== undefined ? { hour: targetHour } : {}),
        message: 'No-news broadcast queued in background',
      });

      void broadcastNoNews(bot as unknown as Bot, { hour: targetHour })
        .then((result) => {
          console.log(
            `✅ Background no-news broadcast (hour=${targetHour ?? 'all'}) completed:`,
            result,
          );
        })
        .catch(async (err: unknown) => {
          await reportError({
            context: 'api.internal.no-news.background',
            error: err,
            severity: ErrorSeverity.ERROR,
            meta: { targetHour },
          });
        });

      return;
    } catch (err: unknown) {
      await reportError({
        context: 'api.internal.no-news',
        error: err,
        severity: ErrorSeverity.ERROR,
      });
      sendJson(res, 500, { success: false, error: getErrorMessage(err) });
      return;
    }
  }

  sendJson(res, 404, { error: 'Not Found' });
}
