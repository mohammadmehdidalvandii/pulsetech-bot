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
