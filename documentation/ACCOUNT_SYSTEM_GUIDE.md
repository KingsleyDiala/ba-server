# Professional Account-Based Authentication System

## Overview

This implementation follows enterprise-level patterns for multi-entity authentication systems. The `Account` model serves as the central authentication entity that can be associated with different types of entities (User, Student, Instructor) through a polymorphic relationship pattern.

## Key Benefits

✅ **Centralized Authentication**: All login credentials and API access are managed through the Account model  
✅ **Flexible Entity Access**: Users, Students, and Instructors can optionally have API access  
✅ **Professional Architecture**: Follows enterprise patterns used by companies like Slack, Discord, and GitHub  
✅ **Scalable**: Easy to add new entity types without breaking existing functionality  
✅ **Security-First**: Centralized session management, audit logs, and access control

## Architecture

### Core Models

#### 1. Account (Central Authentication Entity)

```prisma
model Account {
  id                  String       @id @default(cuid())
  email               String       @unique @db.VarChar(100)
  password            String?      @db.VarChar(200)
  entity_type         EntityType   // USER, STUDENT, INSTRUCTOR
  entity_id           String       // The ID of the related entity
  is_active           Boolean      @default(true)

  // Relations
  roles               AccountRole[]
  sessions            Session[]
  device_sessions     DeviceSession[]
  login_logs          LoginLog[]
  audit_logs          AuditLog[]
}
```

#### 2. EntityType Enum

```prisma
enum EntityType {
  USER
  STUDENT
  INSTRUCTOR
}
```

#### 3. Account Roles (RBAC)

```prisma
model AccountRole {
  account_id  String
  role_id     String
  account     Account   @relation(fields: [account_id], references: [id])
  role        Role      @relation(fields: [role_id], references: [id])
}
```

## How It Works

### 1. **Account Creation Flow**

```typescript
// Example: Creating an account for a User
const user = await prisma.user.create({
  data: {
    first_name: "John",
    last_name: "Doe",
    email: "john@example.com",
  },
});

const account = await prisma.account.create({
  data: {
    email: "john@example.com",
    password: hashedPassword,
    entity_type: "USER",
    entity_id: user.id,
    is_active: true,
  },
});

// Assign roles
await prisma.accountRole.create({
  data: {
    account_id: account.id,
    role_id: adminRoleId,
  },
});
```

### 2. **Authentication Flow**

```typescript
// Login Process
async function authenticateUser(email: string, password: string) {
  const account = await prisma.account.findUnique({
    where: { email },
    include: {
      roles: {
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!account || !account.is_active) {
    throw new Error("Account not found or inactive");
  }

  const isValidPassword = await bcrypt.compare(password, account.password);
  if (!isValidPassword) {
    throw new Error("Invalid credentials");
  }

  // Get the associated entity
  let entityData;
  switch (account.entity_type) {
    case "USER":
      entityData = await prisma.user.findUnique({
        where: { id: account.entity_id },
      });
      break;
    case "STUDENT":
      entityData = await prisma.student.findUnique({
        where: { id: account.entity_id },
      });
      break;
    case "INSTRUCTOR":
      entityData = await prisma.drivingInstructor.findUnique({
        where: { id: account.entity_id },
      });
      break;
  }

  return {
    account,
    entity: entityData,
    permissions: account.roles.flatMap((role) =>
      role.role.permissions.map((p) => p.permission.name)
    ),
  };
}
```

### 3. **API Access Control**

```typescript
// Middleware for checking API access
async function checkApiAccess(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace("Bearer ", "");

  const session = await prisma.session.findUnique({
    where: { session_token: token },
    include: {
      account: {
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: {
                      permission: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session || !session.account.is_active) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  req.account = session.account;
  req.permissions = session.account.roles.flatMap((role) =>
    role.role.permissions.map((p) => p.permission.name)
  );

  next();
}
```

## Usage Examples

### 1. **Creating Different Entity Types with Accounts**

```typescript
// Create a Student with Account (optional API access)
async function createStudentWithAccount(
  studentData: any,
  needsApiAccess: boolean = false
) {
  const student = await prisma.student.create({
    data: studentData,
  });

  if (needsApiAccess) {
    const account = await prisma.account.create({
      data: {
        email: studentData.email,
        password: await bcrypt.hash(temporaryPassword, 10),
        entity_type: "STUDENT",
        entity_id: student.id,
        is_active: true,
      },
    });

    // Assign student role
    await prisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: studentRoleId,
      },
    });
  }

  return student;
}

// Create an Instructor with Account (optional API access)
async function createInstructorWithAccount(
  instructorData: any,
  needsApiAccess: boolean = false
) {
  const instructor = await prisma.drivingInstructor.create({
    data: instructorData,
  });

  if (needsApiAccess) {
    const account = await prisma.account.create({
      data: {
        email: instructorData.email,
        password: await bcrypt.hash(temporaryPassword, 10),
        entity_type: "INSTRUCTOR",
        entity_id: instructor.id,
        is_active: true,
      },
    });

    // Assign instructor role
    await prisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: instructorRoleId,
      },
    });
  }

  return instructor;
}
```

### 2. **Querying with Account Context**

```typescript
// Get account with associated entity
async function getAccountWithEntity(accountId: string) {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
  });

  if (!account) return null;

  let entity;
  switch (account.entity_type) {
    case "USER":
      entity = await prisma.user.findUnique({
        where: { id: account.entity_id },
      });
      break;
    case "STUDENT":
      entity = await prisma.student.findUnique({
        where: { id: account.entity_id },
        include: {
          branch: true,
          appointments: true,
        },
      });
      break;
    case "INSTRUCTOR":
      entity = await prisma.drivingInstructor.findUnique({
        where: { id: account.entity_id },
        include: {
          branch: true,
          lessons: true,
        },
      });
      break;
  }

  return { account, entity };
}
```

### 3. **Permission-Based Access Control**

```typescript
// Check specific permissions
function hasPermission(
  permissions: string[],
  requiredPermission: string
): boolean {
  return permissions.includes(requiredPermission);
}

// Route protection
app.get("/api/admin/users", checkApiAccess, (req, res) => {
  if (!hasPermission(req.permissions, "MANAGE_USERS")) {
    return res.status(403).json({ error: "Insufficient permissions" });
  }

  // Admin logic here
});

app.get("/api/student/appointments", checkApiAccess, (req, res) => {
  if (
    req.account.entity_type !== "STUDENT" &&
    !hasPermission(req.permissions, "VIEW_ALL_APPOINTMENTS")
  ) {
    return res.status(403).json({ error: "Access denied" });
  }

  // Student appointments logic here
});
```

## Migration Strategy

### 1. **Data Migration**

```sql
-- Create accounts for existing users
INSERT INTO accounts (id, email, password, entity_type, entity_id, is_active, created_at)
SELECT
  gen_random_uuid(),
  email,
  password,
  'USER',
  id,
  CASE WHEN status = 'AKTIV' THEN true ELSE false END,
  created_at
FROM users
WHERE email IS NOT NULL;

-- Create accounts for students who need API access
INSERT INTO accounts (id, email, password, entity_type, entity_id, is_active, created_at)
SELECT
  gen_random_uuid(),
  email,
  NULL, -- They'll need to set password later
  'STUDENT',
  id,
  true,
  created_at
FROM students
WHERE email IS NOT NULL
AND status = 'Aktiv';

-- Migrate user roles to account roles
INSERT INTO account_roles (id, account_id, role_id, created_at)
SELECT
  gen_random_uuid(),
  a.id,
  ur.role_id,
  ur.created_at
FROM user_roles ur
JOIN accounts a ON a.entity_id = ur.user_id AND a.entity_type = 'USER';
```

### 2. **Update Application Code**

- Replace all authentication logic to use Account model
- Update session management to reference accounts
- Modify authorization middleware to work with AccountRole
- Update audit logging to reference accounts

## Best Practices

### 1. **Security**

- Always hash passwords before storing
- Use secure session tokens
- Implement proper rate limiting
- Log all authentication attempts

### 2. **Performance**

- Index frequently queried fields
- Use database-level constraints
- Implement proper caching for permissions

### 3. **Maintainability**

- Keep entity-specific logic in respective models
- Use the Account model only for authentication/authorization
- Implement proper error handling and logging

## Conclusion

This account-based system provides a professional, scalable foundation for your multi-entity authentication needs. It separates concerns between authentication (Account) and business logic (User/Student/Instructor), making it easier to maintain and extend as your application grows.

The polymorphic relationship pattern is battle-tested and used by major platforms to handle similar requirements where different entity types need varying levels of system access.
