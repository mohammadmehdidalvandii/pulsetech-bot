import type { Newsletter, User } from './index.js';

export type EmailNewsletterInput = Partial<Pick<Newsletter, 'title' | 'content_blocks'>> | null;

export type EmailRecipientInput = Partial<Pick<User, 'email'>> | null;

export interface BuiltNewsletterEmail {
  subject: string;
  html: string;
}
