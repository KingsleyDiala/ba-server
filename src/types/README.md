# Types Directory

TypeScript type definitions and Express extensions.

## Structure

```
types/
├── api/           # API request/response types
├── express/       # Express Request/Response extensions
├── services/      # Service return types
└── i18n.d.ts      # i18next type augmentation
```

## Express Request Extensions

The `express/` folder extends Express Request with authenticated user data:

```typescript
// types/express/index.d.ts
declare global {
  namespace Express {
    interface Request {
      user?: UserPayload;
      account?: Account;
      session?: Session;
      token?: string;
      isNextAuthRequest?: boolean;
    }
  }
}
```

## Usage in Controllers

```typescript
// After auth middleware, these are available
const userId = req.user?.id;
const accountId = req.account?.id;
const sessionId = req.session?.id;
```

## API Types

Define request/response shapes:

```typescript
// types/api/student.ts
export interface CreateStudentRequest {
  firstName: string;
  lastName: string;
  email: string;
  birthDate: string;
}

export interface StudentResponse {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: Date;
}
```

## Service Types

Types for service return values:

```typescript
// types/services/student.ts
import { Prisma } from "@prisma/client";

export type StudentWithRelations = Prisma.StudentGetPayload<{
  include: {
    courses: true;
    lessons: true;
    instructor: true;
  };
}>;
```

## i18next Types

Extend i18next for type-safe translations:

```typescript
// types/i18n.d.ts
import "i18next";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof import("../locales/en/common.json");
      errors: typeof import("../locales/en/errors.json");
    };
  }
}
```

## Best Practices

1. Use strict TypeScript (no `any`)
2. Export types from barrel files (`index.ts`)
3. Use Prisma-generated types when possible
4. Keep API types close to their usage
