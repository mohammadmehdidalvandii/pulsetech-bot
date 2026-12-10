export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'DATABASE_ERROR'
  | 'EXTERNAL_SERVICE_ERROR'
  | 'CONFIG_ERROR'
  | 'INTERNAL_ERROR';

export interface AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly isOperational: boolean;
  readonly context?: Record<string, unknown>;
}

export interface CreateErrorOptions {
  statusCode?: number;
  code?: ErrorCode;
  isOperational?: boolean;
  context?: Record<string, unknown>;
  cause?: unknown;
}

export function createAppError(message: string, options: CreateErrorOptions = {}): AppError {
  const err = new Error(message, { cause: options.cause });

  return Object.assign(err, {
    name: options.code ?? 'APP_ERROR',
    statusCode: options.statusCode ?? 500,
    code: options.code ?? ('INTERNAL_ERROR' as const),
    isOperational: options.isOperational ?? true,
    context: options.context,
  });
}

export function validationError(message: string, context?: Record<string, unknown>): AppError {
  return createAppError(message, {
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    context,
  });
}

export function unauthorizedError(message = 'Unauthorized access'): AppError {
  return createAppError(message, {
    statusCode: 401,
    code: 'UNAUTHORIZED',
  });
}

export function notFoundError(message: string, context?: Record<string, unknown>): AppError {
  return createAppError(message, {
    statusCode: 404,
    code: 'NOT_FOUND',
    context,
  });
}

export function externalServiceError(service: string, message: string, cause?: unknown): AppError {
  return createAppError(`${service}: ${message}`, {
    statusCode: 502,
    code: 'EXTERNAL_SERVICE_ERROR',
    context: { service },
    cause,
  });
}

export function isAppError(error: unknown): error is AppError {
  return (
    error instanceof Error &&
    'statusCode' in error &&
    typeof (error as AppError).statusCode === 'number' &&
    'code' in error &&
    typeof (error as AppError).code === 'string'
  );
}
