# RBAC Permission Usage Guide

## Overview

The `authorizeAccountPermissions` function provides fine-grained permission-based access control using a **Granular CRUD pattern** (CREATE, READ, UPDATE, DELETE).

## Permission Naming Convention

All permissions follow the Granular CRUD pattern:

- `CREATE_X` - Create new records
- `READ_X` - View/list records
- `UPDATE_X` - Edit existing records
- `DELETE_X` - Delete records
- Action permissions (`MANAGE_*`, `SIGN_*`, `BOOK_*`, etc.) for non-CRUD operations

## How It Works

### Function Signature

```typescript
authorizeAccountPermissions(...permissions: string[])
```

The function accepts one or more permission names and checks if the authenticated account has ANY of those permissions.

## Implementation Examples

### 1. User Management Routes (`userRoutes.ts`)

```typescript
// Read user data
.get(
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  getUserController
)

// Create users
.post(
  authenticateAccount,
  authorizeAccountPermissions("CREATE_USERS"),
  createUserController
)

// Update users
.patch(
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_USERS"),
  updateUserController
)

// Delete users
.delete(
  authenticateAccount,
  authorizeAccountPermissions("DELETE_USERS"),
  deleteUserController
)
```

### 2. Student Management Routes (`studentRoutes.ts`)

```typescript
// Get students
.get(
  authenticateAccount,
  authorizeAccountPermissions("READ_STUDENTS"),
  getStudents
)

// Create student
.post(
  authenticateAccount,
  authorizeAccountPermissions("CREATE_STUDENTS"),
  registerStudent
)

// Update student
.patch(
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_STUDENTS"),
  updateStudent
)

// Delete student
.delete(
  authenticateAccount,
  authorizeAccountPermissions("DELETE_STUDENTS"),
  deleteStudent
)
```

### 3. Lesson Management Routes (`lessonRoutes.ts`)

```typescript
// Create lessons - Students can book, Instructors can create
.post(
  authenticateAccount,
  authorizeAccountPermissions("BOOK_LESSONS", "TEACH_LESSONS"),
  registerLesson
)

// Update lessons - Instructors and users with update permissions
.patch(
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "UPDATE_STUDENTS"),
  updateLessonController
)

// Delete lessons - Instructors and users with delete permissions
.delete(
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "DELETE_STUDENTS"),
  deleteLessonController
)
```

### 4. Role Management Routes (`role-routes.ts`)

```typescript
// Assign/Remove roles - requires MANAGE_ROLES permission
.post(
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_ROLES"),
  assignRole
)

// Create new roles - requires MANAGE_SYSTEM permission (highest level)
.post(
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_SYSTEM"),
  createNewRole
)
```

## Available Permissions

### User Management

- `CREATE_USERS` - Create new users
- `READ_USERS` - View user data
- `UPDATE_USERS` - Edit existing users
- `DELETE_USERS` - Delete users
- `MANAGE_ROLES` - Manage user roles and permissions

### Student Management

- `CREATE_STUDENTS` - Create new students
- `READ_STUDENTS` - View student data
- `UPDATE_STUDENTS` - Edit existing students
- `DELETE_STUDENTS` - Delete students

### Instructor Management

- `CREATE_INSTRUCTORS` - Create new instructors
- `READ_INSTRUCTORS` - View instructor data
- `UPDATE_INSTRUCTORS` - Edit existing instructors
- `DELETE_INSTRUCTORS` - Delete instructors

### Lesson Management

- `TEACH_LESSONS` - Conduct driving lessons (Instructors)
- `BOOK_LESSONS` - Book driving lessons (Students)
- `CANCEL_LESSONS` - Cancel booked lessons
- `MANAGE_SCHEDULE` - Manage lesson schedules

### Document Management

- `CREATE_DOCUMENTS` - Create new documents
- `READ_DOCUMENTS` - View documents
- `UPDATE_DOCUMENTS` - Edit existing documents
- `DELETE_DOCUMENTS` - Delete documents
- `SIGN_DOCUMENTS` - Sign documents

### Document Templates

- `CREATE_DOCUMENT_TEMPLATE` - Create document templates
- `READ_DOCUMENT_TEMPLATE` - View document templates
- `UPDATE_DOCUMENT_TEMPLATE` - Edit document templates
- `DELETE_DOCUMENT_TEMPLATE` - Delete document templates

### Student Documents

- `CREATE_STUDENT_DOCUMENT` - Create student documents
- `READ_STUDENT_DOCUMENT` - View student documents
- `UPDATE_STUDENT_DOCUMENT` - Edit student documents
- `DELETE_STUDENT_DOCUMENT` - Delete student documents

### Invoices

- `CREATE_INVOICES` - Create invoices
- `READ_INVOICES` - View invoices
- `UPDATE_INVOICES` - Edit invoices
- `DELETE_INVOICES` - Delete invoices
- `MANAGE_PAYMENTS` - Manage payments

### Vehicles

- `CREATE_VEHICLES` - Create vehicles
- `READ_VEHICLES` - View vehicles
- `UPDATE_VEHICLES` - Edit vehicles
- `DELETE_VEHICLES` - Delete vehicles

### Reports

- `CREATE_REPORTS` - Create reports
- `READ_REPORTS` - View reports
- `UPDATE_REPORTS` - Edit reports
- `DELETE_REPORTS` - Delete reports
- `READ_FINANCIAL_REPORTS` - View financial reports

### System Administration

- `READ_AUDIT_LOGS` - View audit logs
- `MANAGE_SYSTEM` - System administration
- `MANAGE_BRANCHES` - Manage branches
- `MANAGE_COMPANY_SETTINGS` - Manage company settings
- `MANAGE_FAHRSCHULE` - Manage driving school
- `READ_FAHRSCHULE` - View driving school data
- `MANAGE_NOTIFICATIONS` - Manage notifications

### Exams

- `SCHEDULE_EXAMS` - Schedule exams
- `MANAGE_EXAM_RESULTS` - Manage exam results

## Permission Matrix by Role

| Role          | Key Permissions                                                                      |
| ------------- | ------------------------------------------------------------------------------------ |
| `SUPER_ADMIN` | All permissions                                                                      |
| `ADMIN`       | Full CRUD on Users, Students, Instructors, Documents, Invoices, Vehicles, Reports    |
| `OWNER`       | Full CRUD on Students, Instructors, Documents, Invoices, Vehicles (limited on Users) |
| `MANAGER`     | Create/Read/Update on Students, Instructors; Read-only on Invoices, Vehicles         |
| `INSTRUCTOR`  | Read Students, Teach Lessons, Sign Documents                                         |
| `STUDENT`     | Book/Cancel Lessons, Read own documents and invoices                                 |
| `USER`        | Basic access (Read Fahrschule only)                                                  |

## Benefits

1. **Granular CRUD Control** - Separate permissions for Create, Read, Update, Delete
2. **Flexible authorization** - Multiple permissions can be checked with OR logic
3. **German localization** - All descriptions are in German for driving school context
4. **Audit trail** - All permission checks are logged for security auditing
5. **Consistent naming** - Predictable permission names across all entities
