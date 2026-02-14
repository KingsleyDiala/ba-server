# Services Directory

Business logic and database operations encapsulated in reusable services.

## Structure

```
services/
├── db/                      # Database operations
│   ├── auth/                # Authentication services
│   │   ├── account-service.ts
│   │   ├── session-service.ts
│   │   ├── token-service.ts
│   │   ├── role-service.ts
│   │   └── userService.ts
│   ├── fahrschule/          # Driving school services (36+)
│   │   ├── students.ts
│   │   ├── courses.ts
│   │   ├── invoiceService.ts
│   │   └── ...
│   ├── auxFunctions.ts
│   └── countries.ts
├── document-service.ts      # PDF generation
├── notification-service.ts  # Notification CRUD
├── pdf-signature-service.ts # Digital signatures
├── email/                   # Email templates
├── files/                   # S3 integration
└── utils/                   # Service helpers
```

## Service Pattern

```typescript
import prisma from "@/prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

// Get with relations
export const getStudentById = async (id: string) => {
  const student = await prisma.student.findUnique({
    where: { id, deleted_at: null },
    include: {
      courses: true,
      lessons: true
    }
  });

  if (!student) {
    throw new NotFoundError("Student not found");
  }

  return student;
};

// Create
export const createStudent = async (data: CreateStudentInput) => {
  return prisma.student.create({
    data: {
      ...data,
      created_at: new Date()
    }
  });
};

// Soft delete
export const deleteStudent = async (id: string) => {
  return prisma.student.update({
    where: { id },
    data: { deleted_at: new Date() }
  });
};
```

## Naming Conventions

- Prefix with action verb: `get`, `create`, `update`, `delete`
- Use singular for single item: `getStudentById`
- Use plural for lists: `getStudents`

## Error Handling

Throw specific `AppError` subclasses:

```typescript
import { BadRequestError, NotFoundError, ConflictError } from "@/middleware/appError.js";

// Not found
if (!record) throw new NotFoundError("Record not found");

// Validation
if (!isValid) throw new BadRequestError("Invalid data", { field: "email" });

// Duplicate
if (exists) throw new ConflictError("Email already registered");
```

## Database Patterns

### Soft Deletes

Always filter by `deleted_at: null`:

```typescript
const students = await prisma.student.findMany({
  where: { deleted_at: null }
});
```

### Include Relations

Use `include` for eager loading:

```typescript
const student = await prisma.student.findUnique({
  where: { id },
  include: {
    courses: true,
    lessons: { include: { instructor: true } }
  }
});
```

### Transactions

Use for multi-step operations:

```typescript
await prisma.$transaction(async (tx) => {
  const student = await tx.student.create({ data: studentData });
  await tx.enrollment.create({ data: { studentId: student.id, ...enrollmentData } });
  return student;
});
```

## Adding a New Service

1. Create file in `services/db/` or `services/`
2. Import Prisma client
3. Export named functions
4. Use proper error handling
5. Apply soft delete pattern
