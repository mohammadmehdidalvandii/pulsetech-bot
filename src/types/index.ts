export const CATEGORY_KEYS = ['ai', 'frontend', 'backend', 'devops', 'security', 'tools'] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export type DeliveryChannel = 'telegram' | 'email' | 'both';
export type SingleChannel = 'telegram' | 'email';
export type UserStatus = 'active' | 'unsubscribed' | 'blocked';
export type DeliveryStatus = 'pending' | 'sent' | 'failed';
export type SupportStatus = 'open' | 'answered';

export interface User {
  id: number;
  telegram_id: string; // node-postgres returns BIGINT as string by default
  username: string | null;
  email: string;
  status: UserStatus;
  delivery_channel: DeliveryChannel;
  subscribed_categories: CategoryKey[];
  consent_given: boolean;
  consent_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface ContentBlock {
  category: CategoryKey;
  title: string;
  summary: string;
  url: string;
  source?: string;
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
  retry_count: number;
  next_retry_at: Date | null;
  last_error: string | null;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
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
