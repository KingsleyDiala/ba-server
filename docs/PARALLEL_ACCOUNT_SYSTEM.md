# Parallel Account Authentication System

## Overview

This document describes the implementation of a parallel Account-based authentication system alongside the existing User-based system. This approach enables a safe migration path to a professional polymorphic authentication architecture.

## Architecture

### Core Components

#### 1. Account Model (Polymorphic Authentication)

- **Purpose**: Central authentication hub supporting multiple entity types
- **Entity Types**: USER, STUDENT, INSTRUCTOR
- **Key Features**:
  - Polymorphic relationships via `entity_type` and `entity_id`
  - Professional email/password authentication
  - Role-Based Access Control (RBAC)
  - Security features (password reset, email verification)

#### 2. Parallel Tables Structure

**New Account-based Tables:**

- `new_sessions` - Account session management
- `new_device_sessions` - Device tracking per account
- `new_login_logs` - Account login audit trails
- `new_audit_logs` - Account action auditing

**Existing User-based Tables** (preserved):

- `sessions` - User session management
- `DeviceSession` - Device tracking per user
- `LoginLog` - User login audit trails
- `AuditLog` - User action auditing

### Database Schema

```sql
-- Core Account table with polymorphic structure
accounts {
  id: String (Primary Key)
  email: String (Unique)
  password: String (Hashed)
  is_active: Boolean
  email_verified: Boolean
  email_verified_at: DateTime
  last_login_at: DateTime
  entity_type: EntityType (USER|STUDENT|INSTRUCTOR)
  entity_id: String (Foreign key to User/Student/DrivingInstructor)
  provider: String (default: "local")
  provider_account_id: String (for OAuth)
  temporary_password: String
  password_reset_token: String
  password_reset_expires: DateTime
  created_at: DateTime
  updated_at: DateTime
  deleted_at: DateTime
  archived_at: DateTime
}

-- Account-based session management
new_sessions {
  id: String (Primary Key)
  account_id: String (Foreign Key -> accounts.id)
  token: String (Unique)
  expires_at: DateTime
  device_id: String
  ip_address: String
  user_agent: String
  created_at: DateTime
  updated_at: DateTime
}

-- Account-based device tracking
new_device_sessions {
  id: String (Primary Key)
  account_id: String (Foreign Key -> accounts.id)
  device_id: String
  device: String
  browser: String
  os: String
  city: String
  country: String
  last_login_at: DateTime
}

-- Account-based login auditing
new_login_logs {
  id: String (Primary Key)
  account_id: String (Foreign Key -> accounts.id)
  ip_address: String
  device: String
  browser: String
  os: String
  city: String
  country: String
  login_at: DateTime
}

-- Account-based action auditing
new_audit_logs {
  id: String (Primary Key)
  account_id: String (Foreign Key -> accounts.id)
  action: String
  entity: String
  entity_id: String
  old_values: JSON
  new_values: JSON
  ip_address: String
  user_agent: String
  created_at: DateTime
}
```

### Polymorphic Relationships

The Account model uses polymorphic relationships to link to different entity types:

```typescript
// Account can link to:
Account.entity_type = 'USER' && Account.entity_id = User.id
Account.entity_type = 'STUDENT' && Account.entity_id = Student.id
Account.entity_type = 'INSTRUCTOR' && Account.entity_id = DrivingInstructor.id
```

## Migration Strategy

### Phase 1: Parallel Implementation ✅ **COMPLETED**

- [x] Create Account model with polymorphic structure
- [x] Create new parallel tables (`new_*` prefixed)
- [x] Preserve existing User-based tables
- [x] Establish proper foreign key relationships
- [x] Apply database migrations

### Phase 2: Authentication Logic (Next Steps)

- [ ] Implement Account-based authentication controllers
- [ ] Create Account registration/login flows
- [ ] Implement RBAC middleware
- [ ] Add account management endpoints

### Phase 3: Data Migration

- [ ] Create migration scripts for existing users
- [ ] Migrate User data to Account system
- [ ] Update session management to use new tables
- [ ] Migrate audit logs and device sessions

### Phase 4: Deprecation

- [ ] Update all controllers to use Account system
- [ ] Deprecate User-based authentication endpoints
- [ ] Remove old tables after validation
- [ ] Clean up legacy code

## Implementation Details

### Database Changes Applied

1. **Account Table Updates**: Added polymorphic fields to existing accounts table
2. **New Tables Created**:
   - `new_sessions`
   - `new_device_sessions`
   - `new_login_logs`
   - `new_audit_logs`
3. **Indexes Created**: Performance indexes for polymorphic queries
4. **Foreign Keys**: Proper relationships between Account and new tables

### Migration Files

- `20250107000001_baseline_init` - Initial baseline migration
- `20250107000002_add_parallel_account_system` - Parallel tables implementation

### Key Benefits

1. **Zero Downtime**: Existing system continues to work
2. **Safe Migration**: Parallel implementation reduces risk
3. **Professional Architecture**: Polymorphic design supports multiple entity types
4. **RBAC Ready**: Built-in role-based access control
5. **Audit Trail**: Comprehensive logging for security compliance

### Security Features

- Password hashing and reset functionality
- Email verification workflow
- Device and login tracking
- Comprehensive audit logging
- Session management with expiration
- IP and user agent tracking

### Next Steps

1. **Implement Account Controllers**: Create authentication endpoints using Account model
2. **RBAC Middleware**: Implement role-based access control
3. **Migration Scripts**: Create utilities to migrate existing User data
4. **Testing**: Comprehensive testing of Account-based authentication
5. **Documentation**: API documentation for new endpoints

## Usage Examples

### Creating an Account

```typescript
const account = await prisma.account.create({
  data: {
    email: "user@example.com",
    password: hashedPassword,
    entity_type: "USER",
    entity_id: user.id,
    is_active: true,
  },
});
```

### Polymorphic Queries

```typescript
// Find all accounts for a specific user
const userAccounts = await prisma.account.findMany({
  where: {
    entity_type: "USER",
    entity_id: userId,
  },
});

// Find account for a student
const studentAccount = await prisma.account.findFirst({
  where: {
    entity_type: "STUDENT",
    entity_id: studentId,
  },
});
```

### Session Management

```typescript
// Create new session
const session = await prisma.newSession.create({
  data: {
    account_id: account.id,
    token: sessionToken,
    expires_at: expirationDate,
    device_id: deviceId,
    ip_address: request.ip,
  },
});
```

## Conclusion

The parallel Account authentication system provides a robust foundation for professional multi-entity authentication while maintaining backward compatibility. The polymorphic design enables clean separation of concerns and supports the complex requirements of a driving school management system.
