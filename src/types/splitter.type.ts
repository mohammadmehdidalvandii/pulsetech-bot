import type { CategoryKey, SentArticle } from './index.js';

export interface CategoryHeaderRule {
  readonly key: CategoryKey;
  readonly keywords: readonly string[];
}

export type DetectedCategory = CategoryKey | 'unknown';

export interface ParsedNewsletterItem {
  category: CategoryKey;
  title: string;
  summary: string;
  url: string;
}

export interface TelegramMessageChunk {
  text: string;
  articles: SentArticle[];
}
