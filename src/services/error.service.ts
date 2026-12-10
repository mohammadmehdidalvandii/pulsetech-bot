import { env } from '../config/env.js';
import { logEvent } from '../repositories/event.repo.js';
import * as userRepo from '../repositories/user.repo.js';
import type { User } from '../types/index.js';

export const ErrorSeverity = {
  WARN: 'WARN',
  ERROR: 'ERROR',
  CRITICAL: 'CRITICAL',
} as const;

export type SeverityLevel = (typeof ErrorSeverity)[keyof typeof ErrorSeverity];

export interface TelegramAlertBot {
  api: {
    sendMessage: (
      chatId: string | number,
      text: string,
      options?: { parse_mode?: 'HTML' },
    ) => Promise<unknown>;
  };
}

export interface ErrorMeta extends Record<string, unknown> {
  user_id?: number;
  telegram_id?: string | number;
  chat_id?: string | number;
  triggered_by?: string | number;
  email?: string;
  username?: string;
  full_name?: string;
}

export interface ReportErrorInput {
  context: string;
  error: unknown;
  severity?: SeverityLevel;
  meta?: ErrorMeta;
  notifyAdmin?: boolean;
}

let botInstance: TelegramAlertBot | null = null;
const alertCooldowns = new Map<string, number>();
const COOLDOWN_MS = 60 * 1000;

export function initErrorNotifier(bot: TelegramAlertBot): void {
  botInstance = bot;
}

function escapeHtml(value: unknown): string {
  const text =
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : JSON.stringify(value ?? '');

  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function extractErrorInfo(error: unknown): { message: string; stack: string | null } {
  if (error instanceof Error) {
    const withDesc = error as Error & { description?: unknown };
    const message =
      typeof withDesc.description === 'string' && withDesc.description.length > 0
        ? withDesc.description
        : error.message || 'Unknown error';
    const stack = error.stack ? error.stack.split('\n').slice(0, 4).join('\n') : null;
    return { message, stack };
  }

  if (typeof error === 'object' && error !== null && 'description' in error) {
    const desc = (error as { description?: unknown }).description;
    if (typeof desc === 'string' && desc.length > 0) {
      return { message: desc, stack: null };
    }
  }

  if (typeof error === 'string' && error.length > 0) {
    return { message: error, stack: null };
  }

  if (error === null || error === undefined) {
    return { message: 'Unknown error', stack: null };
  }

  if (typeof error === 'number' || typeof error === 'boolean' || typeof error === 'bigint') {
    return { message: String(error), stack: null };
  }

  try {
    return { message: JSON.stringify(error), stack: null };
  } catch {
    return { message: 'Unknown error', stack: null };
  }
}

function shouldSendTelegramAlert(dedupeKey: string): boolean {
  const now = Date.now();
  const lastSent = alertCooldowns.get(dedupeKey);
  if (lastSent !== undefined && now - lastSent < COOLDOWN_MS) {
    return false;
  }
  alertCooldowns.set(dedupeKey, now);
  return true;
}

async function enrichUserMeta(rawMeta: ErrorMeta = {}): Promise<ErrorMeta> {
  const meta: ErrorMeta = { ...rawMeta };

  try {
    if (!meta.email) {
      let dbUser: User | null = null;
      if (typeof meta.user_id === 'number') {
        dbUser = await userRepo.findById(meta.user_id);
      } else {
        const tgId = meta.telegram_id ?? meta.chat_id ?? meta.triggered_by;
        if (typeof tgId === 'string' || typeof tgId === 'number') {
          dbUser = await userRepo.findByTelegramId(tgId);
        }
      }

      if (dbUser) {
        meta.user_id = meta.user_id ?? dbUser.id;
        meta.telegram_id = meta.telegram_id ?? dbUser.telegram_id;
        meta.email = dbUser.email;
        if (dbUser.username) {
          meta.username = dbUser.username;
        }
      }
    }
  } catch {
    // Ignore lookup failure so error reporting never breaks
  }

  return meta;
}

function formatUserSection(meta: ErrorMeta): string {
  const userLines: string[] = [];

  if (meta.full_name) {
    userLines.push(`• <b>نام تلگرام:</b> ${escapeHtml(meta.full_name)}`);
  }
  if (meta.username) {
    const cleanUser = meta.username.replace(/^@/, '');
    userLines.push(`• <b>یوزرنیم:</b> @${escapeHtml(cleanUser)}`);
  }
  if (meta.email) {
    userLines.push(`• <b>ایمیل:</b> <code>${escapeHtml(meta.email)}</code>`);
  }
  const tgId = meta.telegram_id ?? meta.chat_id;
  if (tgId !== undefined) {
    userLines.push(`• <b>Telegram ID:</b> <code>${escapeHtml(tgId)}</code>`);
  }
  if (meta.user_id !== undefined) {
    userLines.push(`• <b>DB User ID:</b> <code>${escapeHtml(meta.user_id)}</code>`);
  }

  return userLines.length > 0 ? `\n👤 <b>اطلاعات کاربر:</b>\n${userLines.join('\n')}` : '';
}

export async function reportError({
  context,
  error,
  severity = ErrorSeverity.ERROR,
  meta = {},
  notifyAdmin = true,
}: ReportErrorInput): Promise<void> {
  const { message, stack } = extractErrorInfo(error);
  const enrichedMeta = await enrichUserMeta(meta);

  const icon =
    severity === ErrorSeverity.CRITICAL ? '🚨' : severity === ErrorSeverity.ERROR ? '❌' : '⚠️';

  console.error(
    `${icon} [${severity}] [${context}] ${message}`,
    Object.keys(enrichedMeta).length > 0 ? enrichedMeta : '',
  );

  await logEvent(`error_${severity.toLowerCase()}`, {
    context,
    severity,
    message,
    meta: enrichedMeta,
    stack,
  });

  const adminId = env.adminTelegramId;
  const isAlertable =
    notifyAdmin &&
    (severity === ErrorSeverity.ERROR || severity === ErrorSeverity.CRITICAL) &&
    botInstance !== null &&
    adminId !== null;

  if (!isAlertable || !botInstance || !adminId) {
    return;
  }

  const identifierValue = enrichedMeta.email ?? enrichedMeta.telegram_id ?? 'global';
  const dedupeKey = `${context}:${message}:${String(identifierValue)}`;
  if (!shouldSendTelegramAlert(dedupeKey)) {
    return;
  }

  const userSection = formatUserSection(enrichedMeta);

  const userKeys = new Set(['full_name', 'username', 'email', 'telegram_id', 'chat_id', 'user_id']);
  const otherMetaLines = Object.entries(enrichedMeta)
    .filter(([k]) => !userKeys.has(k))
    .map(([k, v]) => `• <b>${escapeHtml(k)}:</b> <code>${escapeHtml(v)}</code>`)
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
    await botInstance.api.sendMessage(adminId, alertText, {
      parse_mode: 'HTML',
    });
  } catch (telegramErr: unknown) {
    const errMsg = telegramErr instanceof Error ? telegramErr.message : String(telegramErr);
    console.error('⚠️ Failed to send admin Telegram alert:', errMsg);
  }
}
