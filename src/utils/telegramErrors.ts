import { GrammyError, HttpError } from 'grammy';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isNetworkError(err: unknown): boolean {
  if (err instanceof HttpError) {
    return true;
  }

  const message =
    err instanceof Error
      ? err.message
      : isRecord(err) && typeof err.message === 'string'
        ? err.message
        : '';

  return message.includes('Network request for');
}

export function isBlockedError(err: unknown): boolean {
  if (err instanceof GrammyError) {
    return (
      err.error_code === 403 ||
      err.description.includes('Bot was blocked by the user') ||
      err.description.includes('User is deactivated')
    );
  }

  if (!isRecord(err)) {
    return false;
  }

  const errorCode = typeof err.error_code === 'number' ? err.error_code : undefined;
  const description =
    typeof err.description === 'string'
      ? err.description
      : typeof err.message === 'string'
        ? err.message
        : '';

  return (
    errorCode === 403 ||
    description.includes('Bot was blocked by the user') ||
    description.includes('User is deactivated')
  );
}
