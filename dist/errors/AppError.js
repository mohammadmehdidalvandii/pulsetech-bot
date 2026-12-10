export function createAppError(message, options = {}) {
    const err = new Error(message, { cause: options.cause });
    return Object.assign(err, {
        name: options.code ?? 'APP_ERROR',
        statusCode: options.statusCode ?? 500,
        code: options.code ?? 'INTERNAL_ERROR',
        isOperational: options.isOperational ?? true,
        context: options.context,
    });
}
export function validationError(message, context) {
    return createAppError(message, {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        context,
    });
}
export function unauthorizedError(message = 'Unauthorized access') {
    return createAppError(message, {
        statusCode: 401,
        code: 'UNAUTHORIZED',
    });
}
export function notFoundError(message, context) {
    return createAppError(message, {
        statusCode: 404,
        code: 'NOT_FOUND',
        context,
    });
}
export function externalServiceError(service, message, cause) {
    return createAppError(`${service}: ${message}`, {
        statusCode: 502,
        code: 'EXTERNAL_SERVICE_ERROR',
        context: { service },
        cause,
    });
}
export function isAppError(error) {
    return (error instanceof Error &&
        'statusCode' in error &&
        typeof error.statusCode === 'number' &&
        'code' in error &&
        typeof error.code === 'string');
}
