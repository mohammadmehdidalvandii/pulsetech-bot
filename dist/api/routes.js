import { broadcastNewsletter, broadcastNoNews } from '../services/broadcast.service.js';
import { ErrorSeverity, reportError } from '../services/error.service.js';
let activeBroadcastNewsletterId = null;
function getErrorMessage(err) {
    return err instanceof Error ? err.message : String(err);
}
function sendJson(res, statusCode, payload) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
}
function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let raw = '';
        req.on('data', (chunk) => {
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
                const parsed = JSON.parse(raw);
                if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
                    reject(new Error('JSON body must be an object'));
                    return;
                }
                resolve(parsed);
            }
            catch {
                reject(new Error('Invalid JSON body'));
            }
        });
        req.on('error', reject);
    });
}
export async function handleRequest(req, res, bot) {
    const { method, url } = req;
    if (method === 'GET' && url === '/health') {
        sendJson(res, 200, { status: 'ok' });
        return;
    }
    if (method === 'POST' && url === '/internal/broadcast') {
        try {
            const body = await readJsonBody(req);
            const newsletterId = Number(body.newsletter_id);
            if (!newsletterId || Number.isNaN(newsletterId)) {
                sendJson(res, 400, { error: 'newsletter_id is required and must be a number' });
                return;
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
                message: 'Broadcast queued and running in background',
            });
            void broadcastNewsletter(bot, newsletterId)
                .then((stats) => {
                console.log(`✅ Background broadcast #${newsletterId} completed:`, stats);
            })
                .catch(async (err) => {
                console.error(`❌ Background broadcast #${newsletterId} failed:`, err);
                await reportError({
                    context: 'api.internal.broadcast.background',
                    error: err,
                    severity: ErrorSeverity.CRITICAL,
                    meta: { newsletterId },
                });
            })
                .finally(() => {
                activeBroadcastNewsletterId = null;
            });
            return;
        }
        catch (err) {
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
            sendJson(res, 202, {
                success: true,
                accepted: true,
                message: 'No-news broadcast queued in background',
            });
            void broadcastNoNews(bot)
                .then((result) => {
                console.log('✅ Background no-news broadcast completed:', result);
            })
                .catch(async (err) => {
                console.error('❌ Background no-news broadcast failed:', err);
                await reportError({
                    context: 'api.internal.no-news.background',
                    error: err,
                    severity: ErrorSeverity.ERROR,
                });
            });
            return;
        }
        catch (err) {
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
