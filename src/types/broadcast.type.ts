export interface BroadcastOptions {
  hour?: number;
}

export interface BroadcastStats extends Record<string, unknown> {
  newsletter_id: number;
  newsletter_title: string;
  target_hour?: number;
  published_news_items: number;
  targeted_subscribers: number;
  active_subscribers: number;
  new_subscribers_today: number;
  successful_deliveries: number;
  failed_deliveries: number;
  retry_scheduled: number;
  blocked_subscribers: number;
  skipped_duplicates: number;
  email_sent: number;
  email_failed: number;
  email_retry_scheduled: number;
  total_blocked_subscribers?: number;
}

export interface NoNewsBroadcastResult extends Record<string, unknown> {
  sent: number;
  blocked: number;
  failed: number;
}

export interface SummaryRow {
  total_active: number;
  new_today: number;
  total_blocked: number;
}

export type NoNewsOutcome = 'sent' | 'blocked' | 'failed';
