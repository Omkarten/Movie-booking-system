/**
 * Errors thrown with ApiError are treated as expected, client-facing failures:
 * the handler serialises `status`, `code` and `details` as-is. Anything else
 * that reaches the error middleware is treated as a bug and reported as 500.
 */
export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, 'BAD_REQUEST', message, details);
  }

  static notFound(message, details) {
    return new ApiError(404, 'NOT_FOUND', message, details);
  }

  static conflict(message, details) {
    return new ApiError(409, 'CONFLICT', message, details);
  }

  static gone(message, details) {
    return new ApiError(410, 'GONE', message, details);
  }

  static unprocessable(message, details) {
    return new ApiError(422, 'UNPROCESSABLE_ENTITY', message, details);
  }
}
