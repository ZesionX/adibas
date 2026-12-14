// The one error type services throw. The error handler turns it into
// { error: { code, message, details } } with the given HTTP status.
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
