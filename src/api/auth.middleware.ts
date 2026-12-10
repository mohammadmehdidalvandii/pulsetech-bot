import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { env } from '../config/env.js';

export function isAuthorized(req: IncomingMessage): boolean {
  const headerValue = req.headers['x-api-key'];
  const apiKey = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const expectedKey = env.api.key;

  if (!apiKey || !expectedKey) {
    return false;
  }

  const providedBuffer = Buffer.from(apiKey, 'utf8');
  const expectedBuffer = Buffer.from(expectedKey, 'utf8');

  if (providedBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, expectedBuffer);
}
