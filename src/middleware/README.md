# Middleware Directory

Request processing layers for authentication, validation, rate limiting, error handling, and internationalization.

## Structure

```
middleware/
├── appError.ts              # Custom error class hierarchy
├── account-auth-middleware.ts   # JWT verification
├── errorMiddleware.ts       # Global error handler
├── rateLimiterMiddlware.ts  # Rate limiting
├── i18n-middleware.ts       # Language detection
├── nextauth-middleware.ts   # NextAuth session handling
├── auditLogMiddleware.ts    # Audit trail logging
└── validators/              # Zod validation middleware (25+)
    ├── account-validation.ts
    ├── userMiddleware.ts
    └── fahrschule/
```

## Error Classes (`appError.ts`)

```typescript
import {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError
} from "@/middleware/appError.js";

// Usage
throw new BadRequestError("Invalid email format", { field: "email" });
throw new NotFoundError("Student not found");
throw new UnauthorizedError("Invalid credentials");
throw new ForbiddenError("Access denied");
```

## Authentication Middleware

```typescript
import { accountAuthMiddleware } from "@/middleware/account-auth-middleware.js";

// Protects routes - sets req.user, req.account, req.session
router.get("/profile", accountAuthMiddleware, getProfile);
```

## Rate Limiting

```typescript
import {
  globalLimiter,
  authLimiter,
  passwordResetLimiter,
  createCustomLimiter
} from "@/middleware/rateLimiterMiddlware.js";

// Apply to routes
router.post("/login", authLimiter, loginController);
router.post("/reset-password", passwordResetLimiter, resetController);

// Custom limiter
const uploadLimiter = createCustomLimiter({
  windowMs: 60 * 1000,  // 1 minute
  max: 10               // 10 requests
});
```

## Validation Middleware

```typescript
// validators/fahrschule/student-validation.ts
import { validateCreateStudent } from "@/middleware/validators/fahrschule/student-validation.js";

router.post("/students", validateCreateStudent, createStudentController);
```

Create validators using Zod:

```typescript
import { z } from "zod";
import { validateRequest } from "@/middleware/validators/validate-request.js";

const createStudentSchema = z.object({
  body: z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email()
  })
});

export const validateCreateStudent = validateRequest(createStudentSchema);
```

## Middleware Order

Applied in `createServer()`:

1. CORS
2. Helmet (security headers)
3. Body parser
4. i18n middleware
5. Global rate limiter
6. Routes (with auth + validation)
7. Error middleware (last)

## Adding New Middleware

1. Create file in `/middleware/`
2. Export middleware function
3. Apply in route or globally in `server.ts`
4. Handle errors by calling `next(error)`
