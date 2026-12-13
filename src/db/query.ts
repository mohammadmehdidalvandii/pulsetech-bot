import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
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

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    if (typeof err === 'object' && err !== null && 'code' in err && 'statusCode' in err) {
      throw err;
    }
    throw createAppError('Database transaction failed', {
      statusCode: 500,
      code: 'DATABASE_ERROR',
      cause: err,
    });
  } finally {
    client.release();
  }
}
