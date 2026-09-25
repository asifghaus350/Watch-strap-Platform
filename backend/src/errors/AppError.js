/**
 * An expected, client-facing error. The error middleware turns it into a
 * response with the given status code and message.
 */
class AppError extends Error {
  constructor(message, statusCode = 400, errors = undefined) {
    super(message);

    this.name = "AppError";
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
