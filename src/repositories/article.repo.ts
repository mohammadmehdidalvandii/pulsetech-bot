import { queryMany, queryOne } from '../db/query.js';
import type { CategoryKey, SentArticle } from '../types/index.js';

export interface CreateSentArticleInput {
  newsletterId: number | null;
  category: CategoryKey;
  title: string;
  summary: string;
  url: string;
  rawContent?: string | null;
}

const ARTICLE_SELECT_COLUMNS = `
  id, newsletter_id, newsletter_date, category, title,
  summary, url, raw_content, ai_deep_summary, helpful_count, created_at
`;

export async function findArticleById(id: number): Promise<SentArticle | null> {
  return queryOne<SentArticle>(
    `SELECT ${ARTICLE_SELECT_COLUMNS} FROM sent_articles WHERE id = $1`,
    [id],
  );
}

export async function findArticlesByNewsletterId(newsletterId: number): Promise<SentArticle[]> {
  return queryMany<SentArticle>(
    `SELECT ${ARTICLE_SELECT_COLUMNS}
     FROM sent_articles
     WHERE newsletter_id = $1
     ORDER BY id ASC`,
    [newsletterId],
  );
}

export async function createSentArticle(
  input: CreateSentArticleInput,
): Promise<SentArticle | null> {
  return queryOne<SentArticle>(
    `INSERT INTO sent_articles (
       newsletter_id, newsletter_date, category, title, summary, url, raw_content
     )
     VALUES ($1, CURRENT_DATE, $2, $3, $4, $5, $6)
     RETURNING ${ARTICLE_SELECT_COLUMNS}`,
    [
      input.newsletterId,
      input.category,
      input.title,
      input.summary,
      input.url,
      input.rawContent ?? null,
    ],
  );
}

export async function saveDeepSummary(
  articleId: number,
  deepSummary: string,
): Promise<SentArticle | null> {
  return queryOne<SentArticle>(
    `UPDATE sent_articles
     SET ai_deep_summary = $1
     WHERE id = $2
     RETURNING ${ARTICLE_SELECT_COLUMNS}`,
    [deepSummary, articleId],
  );
}

export async function incrementHelpfulCount(articleId: number): Promise<number> {
  const updated = await queryOne<{ helpful_count: number }>(
    `UPDATE sent_articles
     SET helpful_count = helpful_count + 1
     WHERE id = $1
     RETURNING helpful_count`,
    [articleId],
  );
  return updated?.helpful_count ?? 0;
}
