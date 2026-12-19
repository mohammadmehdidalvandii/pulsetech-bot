import type { User } from './index.js';

export type EmailDeliveryRecipient = Pick<
  User,
  'id' | 'email' | 'delivery_channel' | 'subscribed_categories'
>;

export interface DeliverEmailOptions {
  force?: boolean;
}

export type EmailDeliveryOutcome =
  | 'skipped_channel'
  | 'skipped_no_email'
  | 'skipped_no_matching_categories'
  | 'skipped_duplicate'
  | 'sent'
  | 'pending'
  | 'failed';

export interface EmailDeliveryResult {
  outcome: EmailDeliveryOutcome;
}

export interface SendEmailPayload {
  deliveryId: number;
  to: string;
  subject: string;
  html: string;
}
