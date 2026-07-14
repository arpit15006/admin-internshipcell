export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational = true;
  public readonly fieldErrors?: Record<string, string[]>;
  constructor(message: string, statusCode = 400, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
export class NotFoundError extends AppError {
  constructor(entity = 'Resource') {
    super(`${entity} not found`, 404);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, 403);
  }
}
export class ValidationError extends AppError {
  constructor(message = 'Validation failed', fieldErrors?: Record<string, string[]>) {
    super(message, 422, fieldErrors);
  }
}
export class ConflictError extends AppError {
  constructor(message = 'Conflict') {
    super(message, 409);
  }
}
