import type { User } from './index.js';

export type TelegramDeliveryRecipient = Pick<
  User,
  'id' | 'telegram_id' | 'delivery_channel' | 'subscribed_categories'
>;

export interface DeliverTelegramOptions {
  force?: boolean;
}

export type TelegramDeliveryOutcome =
  | 'skipped_channel'
  | 'skipped_no_matching_categories'
  | 'skipped_duplicate'
  | 'sent'
  | 'blocked'
  | 'pending'
  | 'failed';

export interface TelegramDeliveryResult {
  outcome: TelegramDeliveryOutcome;
}
