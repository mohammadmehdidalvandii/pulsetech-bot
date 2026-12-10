import * as deliveryRepo from '../repositories/delivery.repo.js';
import * as newsletterRepo from '../repositories/newsletter.repo.js';
import { deliverNewsletterToUser } from '../services/delivery.service.js';
import { deliverNewsletterByEmail } from '../services/emailDelivery.service.js';
import { ErrorSeverity, reportError } from '../services/error.service.js';
const POLL_INTERVAL_MS = 30 * 1000;
export function startRetryWorker(bot) {
    let isProcessing = false;
    const processDueRetries = async () => {
        if (isProcessing) {
            return;
        }
        isProcessing = true;
        try {
            const [dueTelegram, dueEmail] = await Promise.all([
                deliveryRepo.findDueRetries(50, 'telegram'),
                deliveryRepo.findDueRetries(50, 'email'),
            ]);
            const dueDeliveries = [...dueTelegram, ...dueEmail];
            for (const item of dueDeliveries) {
                if (item.user_status !== 'active') {
                    await deliveryRepo.scheduleRetryOrFail(item.id, 99, `Skipped retry: user status is ${item.user_status}`);
                    continue;
                }
                const newsletter = await newsletterRepo.findById(item.newsletter_id);
                if (!newsletter) {
                    continue;
                }
                const now = new Date();
                const userPayload = {
                    id: item.user_id,
                    telegram_id: item.telegram_id,
                    username: null,
                    email: item.email,
                    status: item.user_status,
                    delivery_channel: item.delivery_channel ?? item.channel ?? 'telegram',
                    subscribed_categories: [],
                    consent_given: true,
                    consent_at: now,
                    created_at: now,
                    updated_at: now,
                };
                if (item.channel === 'email') {
                    await deliverNewsletterByEmail(userPayload, newsletter);
                }
                else {
                    await deliverNewsletterToUser(bot, userPayload, newsletter);
                }
            }
        }
        catch (err) {
            await reportError({
                context: 'worker.retry',
                error: err,
                severity: ErrorSeverity.ERROR,
            });
        }
        finally {
            isProcessing = false;
        }
    };
    const timer = setInterval(() => {
        void processDueRetries();
    }, POLL_INTERVAL_MS);
    console.log('⏱️ Retry worker started (polling every 30s)');
    return timer;
}
