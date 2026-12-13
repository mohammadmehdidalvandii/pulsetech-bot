export const CATEGORY_KEYS = ['ai', 'frontend', 'backend', 'devops', 'security', 'tools'] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export type DeliveryChannel = 'telegram' | 'email' | 'both';
export type SingleChannel = 'telegram' | 'email';
export type UserStatus = 'active' | 'unsubscribed' | 'blocked';
export type DeliveryStatus = 'pending' | 'sent' | 'failed';
export type SupportStatus = 'open' | 'answered';
export type ContentBlock = string;

export const ALLOWED_DELIVERY_HOURS = [9, 11, 13, 15, 17, 19, 21] as const;
export type PreferredHour = number;

export interface User {
  id: number;
  telegram_id: string; // node-postgres returns BIGINT as string by default
  username: string | null;
  email: string;
  status: UserStatus;
  delivery_channel: DeliveryChannel;
  subscribed_categories: CategoryKey[];
  preferred_hour: PreferredHour;
  last_sent_date: Date | string | null;
  summary_daily_limit: number;
  summary_used_today: number;
  summary_last_reset: Date | string | null;
  referral_code: string;
  referred_by: string | null;
  stars_balance: number;
  total_referrals: number;
  newsletters_received: number;
  consent_given: boolean;
  consent_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface Referral {
  id: number;
  inviter_telegram_id: string;
  invitee_telegram_id: string;
  created_at: Date;
}

export interface SentArticle {
  id: number;
  newsletter_id: number | null;
  newsletter_date: Date | string;
  category: CategoryKey;
  title: string;
  summary: string;
  url: string;
  raw_content: string | null;
  ai_deep_summary: string | null;
  helpful_count: number;
  created_at: Date;
}

export interface Newsletter {
  id: number;
  title: string;
  content_blocks: ContentBlock[];
  items_count: number;
  created_at: Date;
}

export interface DeliveryRecord {
  id: number;
  user_id: number;
  newsletter_id: number;
  channel: SingleChannel;
  status: DeliveryStatus;
  attempts: number;
  next_retry_at: Date | null;
  last_error: string | null;
  sent_at: Date | null;
  created_at: Date;
  updated_at?: Date;
}

export interface SupportMessage {
  id: number;
  user_id: number;
  message: string;
  admin_reply: string | null;
  status: SupportStatus;
  created_at: Date;
  answered_at: Date | null;
}
