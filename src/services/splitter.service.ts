import * as articleRepo from '../repositories/article.repo.js';
import type { CategoryKey, Newsletter, SentArticle } from '../types/index.js';

const MAX_TELEGRAM_LENGTH = 3900;

interface CategoryHeaderRule {
  readonly key: CategoryKey;
  readonly keywords: readonly string[];
}

const CATEGORY_HEADER_MAP: readonly CategoryHeaderRule[] = [
  { key: 'ai', keywords: ['هوش مصنوعی', 'ai'] },
  { key: 'frontend', keywords: ['فرانت‌اند', 'اکوسیستم وب', 'frontend'] },
  { key: 'backend', keywords: ['بک‌اند', 'دیتابیس', 'backend'] },
  { key: 'devops', keywords: ['دواپس', 'زیرساخت کلود', 'کلود', 'devops'] },
  { key: 'security', keywords: ['امنیت سایبری', 'آسیب‌پذیری', 'security'] },
  { key: 'tools', keywords: ['ابزارها', 'کتابخانه‌ها', 'ترفندهای توسعه', 'tools'] },
];

type DetectedCategory = CategoryKey | 'unknown';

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

function stripDirectionalMarks(text: string): string {
  return text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim();
}

function detectCategoryKeyFromHeader(blockText: string): DetectedCategory | null {
  const trimmed = stripDirectionalMarks(blockText);
  const isHeader =
    !trimmed.includes('\n') && !trimmed.includes('<a ') && /^<b>.*<\/b>$/i.test(trimmed);

  if (!isHeader) {
    return null;
  }

  const plain = trimmed.replace(/^<b>|<\/b>$/gi, '').toLowerCase();

  for (const entry of CATEGORY_HEADER_MAP) {
    if (entry.keywords.some((kw) => plain.includes(kw))) {
      return entry.key;
    }
  }

  return 'unknown';
}

function stripTags(input: string): string {
  return stripDirectionalMarks(input.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUrlFromBlock(blockText: string): string | null {
  const match = blockText.match(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>/i);
  return match?.[1]?.trim() ?? null;
}

function parseArticleFromBlock(
  blockText: string,
  currentCategory: CategoryKey,
): ParsedNewsletterItem | null {
  const url = extractUrlFromBlock(blockText);
  if (!url) {
    return null;
  }

  const boldTitleMatch = blockText.match(/<b>([\s\S]*?)<\/b>/i);
  const anchorTextMatch = blockText.match(/<a\s+[^>]*>([\s\S]*?)<\/a>/i);

  const rawTitle = boldTitleMatch?.[1] ?? anchorTextMatch?.[1] ?? 'خبر فناوری';
  const title = stripTags(rawTitle).slice(0, 300) || 'خبر فناوری';

  const withoutAnchor = blockText.replace(/(?:🔗\s*)?<a\s+[^>]*>[\s\S]*?<\/a>/gi, '');
  const withoutTitle = boldTitleMatch
    ? withoutAnchor.replace(boldTitleMatch[0], '')
    : withoutAnchor;
  const cleanedSummary = stripTags(withoutTitle)
    .replace(/^🔹\s*/, '')
    .trim();
  const summary = cleanedSummary || title;

  return {
    category: currentCategory,
    title,
    summary,
    url,
  };
}

export async function ensureArticlesForNewsletter(newsletter: Newsletter): Promise<SentArticle[]> {
  const existing = await articleRepo.findArticlesByNewsletterId(newsletter.id);
  if (existing.length > 0) {
    return existing;
  }

  const blocks = Array.isArray(newsletter.content_blocks) ? newsletter.content_blocks : [];
  let currentCategory: CategoryKey = 'ai';
  const createdArticles: SentArticle[] = [];

  for (const rawBlock of blocks) {
    const blockText = String(rawBlock).trim();
    if (!blockText) {
      continue;
    }

    const detectedCat = detectCategoryKeyFromHeader(blockText);
    if (detectedCat !== null) {
      if (detectedCat !== 'unknown') {
        currentCategory = detectedCat;
      }
      continue;
    }

    const parsed = parseArticleFromBlock(blockText, currentCategory);
    if (!parsed) {
      continue;
    }

    const saved = await articleRepo.createSentArticle({
      newsletterId: newsletter.id,
      category: parsed.category,
      title: parsed.title,
      summary: parsed.summary,
      url: parsed.url,
    });

    if (saved) {
      createdArticles.push(saved);
    }
  }

  return createdArticles;
}

export function filterNewsletterForUser(
  newsletter: Newsletter,
  subscribedCategories: readonly CategoryKey[],
): Newsletter {
  const blocks = Array.isArray(newsletter.content_blocks) ? newsletter.content_blocks : [];

  if (!Array.isArray(subscribedCategories) || subscribedCategories.length === 0) {
    return newsletter;
  }

  const allowedSet = new Set<CategoryKey>(subscribedCategories);
  const filteredBlocks: string[] = [];
  let includeCurrentSection = true;

  for (const block of blocks) {
    const blockText = String(block);
    const detectedKey = detectCategoryKeyFromHeader(blockText);

    if (detectedKey !== null) {
      includeCurrentSection = detectedKey === 'unknown' || allowedSet.has(detectedKey);
    }

    if (includeCurrentSection) {
      filteredBlocks.push(blockText);
    }
  }

  return {
    ...newsletter,
    content_blocks: filteredBlocks,
  };
}

function formatBlockWithSummaryLink(
  cleanBlock: string,
  matchedArticle: SentArticle | undefined,
  botUsername?: string,
): string {
  if (!matchedArticle || !botUsername) {
    return cleanBlock;
  }

  const deepLink = `https://t.me/${botUsername}?start=sum_${matchedArticle.id}`;
  return `${cleanBlock}\n✨ <a href="${deepLink}">خلاصه‌سازی هوشمند</a>`;
}

export function buildTelegramChunks(
  newsletter: Pick<Newsletter, 'title' | 'content_blocks'>,
  articles: readonly SentArticle[] = [],
  botUsername?: string,
): TelegramMessageChunk[] {
  const header = `📰 <b>${newsletter.title}</b>\n\n`;
  const blocks = Array.isArray(newsletter.content_blocks) ? newsletter.content_blocks : [];

  if (blocks.length === 0) {
    return [{ text: header.trim(), articles: [] }];
  }

  const articlesByUrl = new Map<string, SentArticle>();
  for (const article of articles) {
    articlesByUrl.set(article.url, article);
  }

  const chunks: TelegramMessageChunk[] = [];
  let currentMessage = header;
  let currentArticles: SentArticle[] = [];

  for (const block of blocks) {
    const cleanBlock = String(block).trim();
    if (!cleanBlock) {
      continue;
    }

    const blockUrl = extractUrlFromBlock(cleanBlock);
    const matchedArticle = blockUrl ? articlesByUrl.get(blockUrl) : undefined;
    const formattedBlock = formatBlockWithSummaryLink(cleanBlock, matchedArticle, botUsername);

    if (currentMessage.length + formattedBlock.length + 2 > MAX_TELEGRAM_LENGTH) {
      if (currentMessage.trim().length > 0) {
        chunks.push({ text: currentMessage.trim(), articles: currentArticles });
      }
      currentMessage = `${formattedBlock}\n\n`;
      currentArticles = matchedArticle ? [matchedArticle] : [];
    } else {
      currentMessage += `${formattedBlock}\n\n`;
      if (matchedArticle) {
        currentArticles.push(matchedArticle);
      }
    }
  }

  if (currentMessage.trim().length > 0) {
    chunks.push({ text: currentMessage.trim(), articles: currentArticles });
  }

  return chunks;
}

export function buildTelegramMessages(
  newsletter: Pick<Newsletter, 'title' | 'content_blocks'>,
): string[] {
  return buildTelegramChunks(newsletter).map((chunk) => chunk.text);
}
