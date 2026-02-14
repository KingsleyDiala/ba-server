# Routes Directory

Express route definitions mapping HTTP endpoints to controllers.

## Structure

```
routes/
├── account-routes.ts        # Auth endpoints
├── admin-routes.ts          # Admin operations
├── audit-routes.ts          # Audit logs
├── document-routes.ts       # Documents
├── notification-routes.ts   # Notifications
└── fahrschule/              # Driving school routes (30+)
    ├── student-routes.ts
    ├── instructor-routes.ts
    ├── course-routes.ts
    └── ...
```

## Route Pattern

```typescript
import { Router } from "express";
import { accountAuthMiddleware } from "@/middleware/account-auth-middleware.js";
import { validateCreateStudent } from "@/middleware/validators/fahrschule/student-validation.js";
import { createStudent, getStudents } from "@/controllers/fahrschule/studentController.js";

const router = Router();

// Public routes
router.get("/health", (req, res) => res.json({ status: "ok" }));

// Protected routes
router.use(accountAuthMiddleware);

router.get("/", getStudents);
router.post("/", validateCreateStudent, createStudent);

export default router;
```

## Middleware Order in Routes

```typescript
router.post(
  "/",
  validateRequest,     // 1. Validate request body
  accountAuthMiddleware,  // 2. Check authentication
  createStudent        // 3. Handle request
);
```

## Registration in Server

Routes are registered in `utils/server.ts`:

```typescript
import studentRoutes from "@/routes/fahrschule/student-routes.js";

app.use("/api/v1/students", authLimiter, studentRoutes);
```

## Adding a New Route File

1. Create file: `my-feature-routes.ts`
2. Create `Router` instance
3. Define routes with middleware chain
4. Export as default
5. Register in `utils/server.ts`

## Route Naming Convention

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | List all |
| GET | `/:id` | Get one |
| POST | `/` | Create |
| PUT | `/:id` | Update |
| DELETE | `/:id` | Delete (soft) |
