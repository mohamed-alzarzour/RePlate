// Application Error Classes
// Centralized error types for API routes and Server Actions

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = 'AppError';
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(entity: string, id: string) {
    super(`${entity} with id ${id} not found`, 'NOT_FOUND', 404);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR', 400);
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, 'UNAUTHORIZED', 401);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, 'FORBIDDEN', 403);
    this.name = 'ForbiddenError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 'CONFLICT', 409);
    this.name = 'ConflictError';
  }
}

export class FoodRescueExpiredError extends AppError {
  constructor(itemId: string) {
    super(`Food rescue item ${itemId} has expired`, 'FOOD_RESCUE_EXPIRED', 400);
    this.name = 'FoodRescueExpiredError';
  }
}

export class InsufficientQuantityError extends AppError {
  constructor(requested: number, available: number) {
    super(
      `Requested quantity ${requested} exceeds available quantity ${available}`,
      'INSUFFICIENT_QUANTITY',
      400
    );
    this.name = 'InsufficientQuantityError';
  }
}
