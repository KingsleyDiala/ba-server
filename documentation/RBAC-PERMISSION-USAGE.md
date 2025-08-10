# RBAC Permission Usage Guide

## Overview

The `authorizeAccountPermissions` function is now integrated into your application to provide fine-grained permission-based access control.

## How It Works

### Function Signature

```typescript
authorizeAccountPermissions(...permissions: string[])
```

### Usage in Routes

The function accepts one or more permission names and checks if the authenticated account has ANY of those permissions.

## Implementation Examples

### 1. User Management Routes (`userRoutes.ts`)

```typescript
// Read user data - requires READ_USERS permission
.get(
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  getUserController
)

// Create/Update users - requires WRITE_USERS permission
.patch(
  authenticateAccount,
  authorizeAccountPermissions("WRITE_USERS"),
  updateUserController
)

// Delete users - requires DELETE_USERS permission
.delete(
  authenticateAccount,
  authorizeAccountPermissions("DELETE_USERS"),
  deleteUserController
)
```

### 2. Student Management Routes (`studentRoutes.ts`)

```typescript
// Students can view and manage their own data
// Instructors and admins can view/manage all students
.get(
  authenticateAccount,
  authorizeAccountPermissions("READ_USERS"),
  getStudents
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

// Update lessons - Only instructors and admins
.patch(
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "WRITE_USERS"),
  updateLessonController
)

// Delete lessons - Instructors and users with delete permissions
.delete(
  authenticateAccount,
  authorizeAccountPermissions("TEACH_LESSONS", "DELETE_USERS"),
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

- `READ_USERS` - View user data
- `WRITE_USERS` - Create/update user data
- `DELETE_USERS` - Delete user data

### Role Management

- `MANAGE_ROLES` - Assign/remove roles from accounts
- `MANAGE_SYSTEM` - Full system administration

### Driving School Specific

- `TEACH_LESSONS` - Conduct driving lessons (Instructors)
- `BOOK_LESSONS` - Book driving lessons (Students)

### Reporting

- `READ_REPORTS` - View system reports

## Permission Matrix by Role

| Role          | Permissions                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------- |
| `SUPER_ADMIN` | All permissions                                                                              |
| `ADMIN`       | `READ_USERS`, `WRITE_USERS`, `DELETE_USERS`, `READ_REPORTS`, `TEACH_LESSONS`, `BOOK_LESSONS` |
| `MANAGER`     | `READ_USERS`, `WRITE_USERS`, `READ_REPORTS`, `TEACH_LESSONS`, `BOOK_LESSONS`                 |
| `INSTRUCTOR`  | `READ_USERS`, `TEACH_LESSONS`, `BOOK_LESSONS`                                                |
| `STUDENT`     | `READ_USERS`, `BOOK_LESSONS`                                                                 |
| `USER`        | `READ_USERS`, `BOOK_LESSONS`                                                                 |

## Migration Strategy

The permission system is being gradually rolled out:

1. ✅ **User routes** - Fully migrated to permission-based auth
2. ✅ **Student routes** - Migrated to permission-based auth
3. ✅ **Lesson routes** - Migrated with driving-specific permissions
4. ✅ **Role routes** - Using MANAGE_ROLES and MANAGE_SYSTEM permissions
5. 🔄 **Other routes** - Can be migrated incrementally

## Benefits

1. **Fine-grained control** - Permissions are more specific than roles
2. **Flexible authorization** - Multiple permissions can be checked with OR logic
3. **German localization** - All descriptions are in German for driving school context
4. **Backward compatibility** - Legacy `protect` middleware still works alongside new system
5. **Audit trail** - All permission checks are logged for security auditing

## Next Steps

To complete the migration:

1. Update remaining routes to use `authenticateAccount` + `authorizeAccountPermissions`
2. Remove legacy `protect` middleware imports where no longer needed
3. Test with different user roles to ensure proper access control
4. Monitor audit logs for permission-based access patterns
