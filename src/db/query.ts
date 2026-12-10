import type { QueryResult, QueryResultRow } from 'pg';
import { pool } from '../config/db.js';
import { createAppError } from '../errors/AppError.js';

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  try {
    return await pool.query<T>(text, params);
  } catch (err) {
    throw createAppError('Database query failed', {
      statusCode: 500,
      code: 'DATABASE_ERROR',
      context: { sql: text },
      cause: err,
    });
  }
}

export async function queryOne<T extends QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<T | null> {
  const result = await query<T>(text, params);
  return result.rows[0] ?? null;
}

export async function queryMany<T extends QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<T[]> {
  const result = await query<T>(text, params);
  return result.rows;
}
