# Schema Refactoring Plan: Professional Account Structure

## Current Issues

The current schema is a hybrid that needs to be converted to a proper polymorphic account-based system.

## Changes Made to Schema

### 1. Account Model - Complete Redesign

**Before**: Mixed OAuth/user-based structure with user_id reference
**After**: Pure polymorphic structure with entity_type/entity_id

**Key Changes**:

- ✅ Removed `user_id`, `type`, OAuth fields (`refresh_token`, `access_token`, etc.)
- ✅ Made `entity_type` and `entity_id` required (no defaults)
- ✅ Added proper authentication fields (`email_verified_at`, `last_login_at`, etc.)
- ✅ Added security fields (`password_reset_token`, `password_reset_expires`)
- ✅ Added proper relationships to sessions, logs, etc.

### 2. Session Model - Account-Based

**Before**: `user_id` + optional `account_id`
**After**: Required `account_id` only

### 3. DeviceSession Model - Account-Based

**Before**: `user_id` + optional `account_id`
**After**: Required `account_id` with proper foreign key

### 4. LoginLog Model - Account-Based

**Before**: `user_id` + optional `account_id`  
**After**: Required `account_id` with proper foreign key

### 5. AuditLog Model - Account-Based

**Before**: `user_id` + optional `account_id`
**After**: Required `account_id` with proper foreign key

### 6. AccountRole Model - Proper RBAC

**Before**: No foreign key relationships
**After**: Proper relationships to Account and Role models

### 7. Role Model - Enhanced

**Before**: Only UserRole relationships
**After**: Both UserRole and AccountRole relationships

## Professional Architecture Benefits

1. **Polymorphic Authentication**: One account can represent User, Student, or Instructor
2. **Centralized Security**: All auth logic in Account model
3. **RBAC Support**: Role-based access control via AccountRole
4. **Audit Trail**: All activities tracked via account_id
5. **Session Management**: Account-based session tracking
6. **Device Management**: Account-based device tracking

## Data Migration Strategy

Since this is a breaking change that requires data migration, we need to:

1. **Preserve Existing Data**: Current accounts, users, sessions, etc.
2. **Create New Relationships**: Map old user_id references to new account structure
3. **Update Foreign Keys**: Point all references to accounts instead of users
4. **Clean Up**: Remove deprecated columns after migration

## Next Steps

1. ✅ Schema updated to professional structure
2. 🔄 **Need**: Data migration script for production safety
3. 🔄 **Need**: Update application code to use new Account model
4. 🔄 **Need**: Test authentication flow with new structure

## Migration Commands

For development (with data loss acceptable):

```bash
npx prisma migrate reset  # Drops all data
npx prisma migrate dev --name professional_account_structure
```

For production (with data preservation):

```bash
# Custom migration script needed
# Will be created separately
```

## API Impact

The new structure will require updates to:

- Authentication controllers
- Session management
- User registration/login flows
- Role assignment logic
- Audit logging

## Security Enhancements

1. **Account-based sessions**: All sessions tied to accounts
2. **Proper password reset**: Token-based reset system
3. **Email verification**: Built into account model
4. **Device tracking**: Account-based device management
5. **Audit trail**: All actions tracked via account_id
