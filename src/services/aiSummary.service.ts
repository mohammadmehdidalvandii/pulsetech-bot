import { env } from '../config/env.js';
import { createAppError, externalServiceError } from '../errors/AppError.js';
import * as articleRepo from '../repositories/article.repo.js';
import type { SentArticle } from '../types/index.js';

interface N8nSummaryWebhookResponse {
  deep_summary?: unknown;
  summary?: unknown;
  text?: unknown;
}

function extractSummaryText(payload: unknown): string {
  const item = Array.isArray(payload) ? (payload[0] as unknown) : payload;

  if (typeof item === 'string' && item.trim().length > 0) {
    return item.trim();
  }

  if (typeof item === 'object' && item !== null) {
    const record = item as N8nSummaryWebhookResponse;
    for (const candidate of [record.deep_summary, record.summary, record.text]) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
  }

  throw externalServiceError('n8n-summary-webhook', 'Response missing deep_summary text');
}

async function requestDeepSummaryFromN8n(article: SentArticle): Promise<string> {
  if (!env.summaryWebhook.url) {
    throw createAppError('N8N_SUMMARY_WEBHOOK_URL is not configured', {
      statusCode: 500,
      code: 'CONFIG_ERROR',
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (env.summaryWebhook.secret) {
    headers['x-webhook-secret'] = env.summaryWebhook.secret;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);

  try {
    const response = await fetch(env.summaryWebhook.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        article_id: article.id,
        newsletter_id: article.newsletter_id,
        category: article.category,
        title: article.title,
        summary: article.summary,
        url: article.url,
        raw_content: article.raw_content,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw externalServiceError('n8n-summary-webhook', `Responded with ${response.status}`, {
        status: response.status,
        body: errorBody,
      });
    }

    const data: unknown = await response.json();
    return extractSummaryText(data);
  } finally {
    clearTimeout(timeout);
  }
}

export async function getOrGenerateDeepSummary(article: SentArticle): Promise<string> {
  if (article.ai_deep_summary && article.ai_deep_summary.trim().length > 0) {
    return article.ai_deep_summary.trim();
  }

  const generated = await requestDeepSummaryFromN8n(article);
  await articleRepo.saveDeepSummary(article.id, generated);
  return generated;
}
