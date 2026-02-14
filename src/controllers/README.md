# Controllers Directory

HTTP request handlers that process incoming requests and orchestrate services.

## Structure

```
controllers/
├── account-controller.ts      # Authentication (login, register, refresh, sessions)
├── admin-controller.ts        # Admin operations
├── audit-controller.ts        # Audit log retrieval
├── document-controller.ts     # Document generation/management
├── document-layout-controller.ts
├── notification-controller.ts # Notifications
├── role-controller.ts         # RBAC management
├── appThemeController.ts      # Theme settings
├── userController.ts          # User profile
├── countries.ts               # Static country data
└── fahrschule/                # Driving school controllers (32+)
    ├── studentController.ts
    ├── instructorController.ts
    ├── courseController.ts
    └── ...
```

## Patterns

### Always Use `expressAsyncHandler`

```typescript
import expressAsyncHandler from "express-async-handler";

export const getUser = expressAsyncHandler(async (req, res) => {
  const user = await userService.getUser(req.params.id);
  res.json(user);
});
```

### Translation Helpers

```typescript
import { createResponseMessages, getLanguageFromReq } from "@/utils/response-translation-helper.js";

export const createStudent = expressAsyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createResponseMessages(language);

  // ... create student logic

  res.status(201).json({
    success: true,
    message: tSuccess("student.created"),
    data: student
  });
});
```

### Error Handling

```typescript
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";

// Throw specific errors - global middleware handles them
throw new NotFoundError("Student not found");
throw new BadRequestError("Invalid email", { field: "email" });
```

### Request/Response Types

Define interfaces at the top of each file:

```typescript
interface CreateStudentBody {
  firstName: string;
  lastName: string;
  email: string;
}

interface StudentResponse {
  id: string;
  firstName: string;
  lastName: string;
}
```

## Adding a New Controller

1. Create file: `my-feature-controller.ts`
2. Define request/response interfaces
3. Wrap handlers with `expressAsyncHandler`
4. Use translation helpers for responses
5. Call services for business logic
6. Throw `AppError` subclasses for errors
