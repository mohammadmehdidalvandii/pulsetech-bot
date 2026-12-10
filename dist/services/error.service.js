import { env } from '../config/env.js';
import { logEvent } from '../repositories/event.repo.js';
import * as userRepo from '../repositories/user.repo.js';
let botInstance = null;
const alertCooldowns = new Map();
const COOLDOWN_MS = 60 * 1000;
export const ErrorSeverity = {
    WARN: 'WARN',
    ERROR: 'ERROR',
    CRITICAL: 'CRITICAL',
};
export function initErrorNotifier(bot) {
    botInstance = bot;
}
function escapeHtml(text = '') {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
function shouldSendTelegramAlert(dedupeKey) {
    const now = Date.now();
    const lastSent = alertCooldowns.get(dedupeKey);
    if (lastSent && now - lastSent < COOLDOWN_MS) {
        return false;
    }
    alertCooldowns.set(dedupeKey, now);
    return true;
}
async function enrichUserMeta(rawMeta = {}) {
    const meta = { ...rawMeta };
    try {
        if (!meta.email) {
            let dbUser = null;
            if (meta.user_id) {
                dbUser = await userRepo.findById(meta.user_id);
            }
            else if (meta.telegram_id || meta.chat_id || meta.triggered_by) {
                const tgId = meta.telegram_id || meta.chat_id || meta.triggered_by;
                dbUser = await userRepo.findByTelegramId(tgId);
            }
            if (dbUser) {
                meta.user_id = meta.user_id || dbUser.id;
                meta.telegram_id = meta.telegram_id || dbUser.telegram_id;
                meta.email = dbUser.email;
                if (dbUser.username)
                    meta.username = dbUser.username;
            }
        }
    }
    catch {
        // Ignore lookup failure so error reporting never breaks
    }
    return meta;
}
function formatUserSection(meta) {
    const userLines = [];
    if (meta.full_name) {
        userLines.push(`• <b>نام تلگرام:</b> ${escapeHtml(meta.full_name)}`);
    }
    if (meta.username) {
        const cleanUser = String(meta.username).replace(/^@/, '');
        userLines.push(`• <b>یوزرنیم:</b> @${escapeHtml(cleanUser)}`);
    }
    if (meta.email) {
        userLines.push(`• <b>ایمیل:</b> <code>${escapeHtml(meta.email)}</code>`);
    }
    if (meta.telegram_id || meta.chat_id) {
        userLines.push(`• <b>Telegram ID:</b> <code>${escapeHtml(meta.telegram_id || meta.chat_id)}</code>`);
    }
    if (meta.user_id) {
        userLines.push(`• <b>DB User ID:</b> <code>${escapeHtml(meta.user_id)}</code>`);
    }
    return userLines.length ? `\n👤 <b>اطلاعات کاربر:</b>\n${userLines.join('\n')}` : '';
}
export async function reportError({ context, error, severity = ErrorSeverity.ERROR, meta = {}, notifyAdmin = true, }) {
    const message = error?.description || error?.message || String(error || 'Unknown error');
    const stack = error?.stack ? error.stack.split('\n').slice(0, 4).join('\n') : null;
    const enrichedMeta = await enrichUserMeta(meta);
    const icon = severity === ErrorSeverity.CRITICAL
        ? '🚨'
        : severity === ErrorSeverity.ERROR
            ? '❌'
            : '⚠️';
    console.error(`${icon} [${severity}] [${context}] ${message}`, Object.keys(enrichedMeta).length ? enrichedMeta : '');
    await logEvent(`error_${severity.toLowerCase()}`, {
        context,
        severity,
        message,
        meta: enrichedMeta,
        stack,
    });
    const isAlertable = notifyAdmin &&
        (severity === ErrorSeverity.ERROR || severity === ErrorSeverity.CRITICAL) &&
        botInstance &&
        env.adminTelegramId;
    if (!isAlertable)
        return;
    const userIdentifier = enrichedMeta.email || enrichedMeta.telegram_id || 'global';
    const dedupeKey = `${context}:${message}:${userIdentifier}`;
    if (!shouldSendTelegramAlert(dedupeKey))
        return;
    const userSection = formatUserSection(enrichedMeta);
    const userKeys = new Set(['full_name', 'username', 'email', 'telegram_id', 'chat_id', 'user_id']);
    const otherMetaLines = Object.entries(enrichedMeta)
        .filter(([k]) => !userKeys.has(k))
        .map(([k, v]) => `• <b>${escapeHtml(k)}:</b> <code>${escapeHtml(JSON.stringify(v))}</code>`)
        .join('\n');
    const alertText = [
        `${icon} <b>PulseTech System Alert (${severity})</b>`,
        `📍 <b>بخش:</b> <code>${escapeHtml(context)}</code>`,
        `💬 <b>خطا:</b> <code>${escapeHtml(message)}</code>`,
        userSection,
        otherMetaLines ? `\n📋 <b>جزئیات فنی:</b>\n${otherMetaLines}` : '',
    ]
        .filter(Boolean)
        .join('\n');
    try {
        await botInstance.api.sendMessage(env.adminTelegramId, alertText, {
            parse_mode: 'HTML',
        });
    }
    catch (telegramErr) {
        console.error('⚠️ Failed to send admin Telegram alert:', telegramErr.message);
    }
}
