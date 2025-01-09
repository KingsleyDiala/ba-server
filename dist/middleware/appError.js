export class AppError extends Error {
    constructor(message, statusCode, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        Error.captureStackTrace(this, this.constructor);
    }
}
export class NotFoundError extends AppError {
    constructor(message) {
        super(message, 404);
    }
}
export class ConflictError extends AppError {
    constructor(message) {
        super(message, 409);
    }
}
export class BadRequestError extends AppError {
    constructor(message) {
        super(message, 400);
    }
}
export class UnauthorizedError extends AppError {
    constructor(message) {
        super(message, 401);
    }
}
export class ForbiddenError extends AppError {
    constructor(message) {
        super(message, 403);
    }
}
export class InternalServerError extends AppError {
    constructor(message) {
        super(message, 500);
    }
}
//# sourceMappingURL=appError.js.map