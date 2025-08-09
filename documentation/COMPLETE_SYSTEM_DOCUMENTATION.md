# Account Authentication System - Complete Documentation

## System Overview

The Account Authentication System is a modern, secure authentication and authorization platform built for a German driving school application. It implements a comprehensive account-based authentication system with Role-Based Access Control (RBAC), session management, and extensive audit logging.

## Documentation Index

### Core Documentation

- **[Authentication Migration](./AUTHENTICATION_MIGRATION.md)** - Complete migration process and phases
- **[API Documentation](./api/routes/accounts.md)** - Comprehensive API endpoint documentation
- **[RBAC Guide](./RBAC-PERMISSION-USAGE.md)** - Role-Based Access Control implementation
- **[Schema Guide](./SCHEMA_REFACTORING_PLAN.md)** - Database schema and refactoring details

### API Routes

- **[Account Routes](./api/routes/accounts.md)** - Account authentication endpoints
- **[Legacy Auth Routes](./api/routes/auth.md)** - ❌ DEPRECATED - Legacy authentication endpoints

## Quick Start

### Authentication Flow

1. **Register Account**

   ```bash
   POST /api/v1/accounts/register
   {
     "email": "user@example.com",
     "password": "SecurePass123!",
     "entity_type": "USER",
     "entity_id": "user_12345"
   }
   ```

2. **Login**

   ```bash
   POST /api/v1/accounts/login
   {
     "email": "user@example.com",
     "password": "SecurePass123!"
   }
   ```

3. **Access Protected Resources**

   ```bash
   GET /api/v1/accounts/profile
   Authorization: Bearer <access_token>
   ```

4. **Refresh Tokens**
   ```bash
   POST /api/v1/accounts/refresh-token
   # Uses refresh token from HTTP-only cookie
   ```

## Key Features

### Security

- ✅ **JWT Authentication** with RS256 signing
- ✅ **Refresh Token Rotation** for enhanced security
- ✅ **HTTP-Only Cookies** for token storage
- ✅ **Rate Limiting** on sensitive endpoints
- ✅ **Password Hashing** with bcrypt
- ✅ **Device Fingerprinting** for session tracking
- ✅ **IP & User Agent Logging** for audit trails

### RBAC System

- ✅ **Polymorphic Account System** (USER, STUDENT, INSTRUCTOR)
- ✅ **Role-Based Permissions** with German localization
- ✅ **Permission Inheritance** through role hierarchy
- ✅ **Entity-Based Access Control** for multi-entity support

### Session Management

- ✅ **Multi-Device Support** with device tracking
- ✅ **Session Lifecycle Management** with automatic cleanup
- ✅ **Concurrent Session Control** across devices
- ✅ **Session Revocation** (single and all devices)

### Audit & Monitoring

- ✅ **Comprehensive Audit Logging** for all actions
- ✅ **Login Activity Tracking** with device information
- ✅ **Security Event Monitoring** for suspicious activity
- ✅ **Data Change Tracking** with before/after values

## System Architecture

### Database Schema

```mermaid
erDiagram
    accounts ||--o{ account_roles : has
    accounts ||--o{ sessions : owns
    accounts ||--o{ device_sessions : tracks
    accounts ||--o{ login_logs : records
    accounts ||--o{ audit_logs : generates
    accounts ||--o{ refresh_tokens : issues

    sessions ||--o{ refresh_tokens : validates

    roles ||--o{ account_roles : assigned_to
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : defined_in

    users ||--o{ accounts : linked_to
```

### Core Tables

| Table             | Purpose             | Records       |
| ----------------- | ------------------- | ------------- |
| `accounts`        | Main account entity | 4 active      |
| `sessions`        | Active sessions     | 0 current     |
| `device_sessions` | Device tracking     | 0 current     |
| `login_logs`      | Login history       | 0 recorded    |
| `audit_logs`      | Action audit trail  | 381 preserved |
| `refresh_tokens`  | Token rotation      | 2 active      |
| `account_roles`   | Role assignments    | 4 assigned    |

## Migration Summary

### Completed Phases

#### ✅ Phase 1: Parallel System Setup

- Created modern account-based authentication tables
- Implemented alongside legacy system for zero downtime
- Added polymorphic entity support (USER, STUDENT, INSTRUCTOR)

#### ✅ Phase 2: RBAC Implementation

- Implemented comprehensive Role-Based Access Control
- Added German localization for roles (USER → Benutzer)
- Created granular permission system

#### ✅ Phase 3: Data Migration

- **4 accounts** successfully migrated from legacy system
- **4 user-account** links established with perfect mapping
- **381 audit logs** migrated with zero data loss
- **4 role assignments** completed for all accounts

#### ✅ Phase 4: Legacy System Removal

- **Complete removal** of legacy authentication system
- **19 route files** updated to use new account middleware
- **Zero legacy code** remaining in codebase
- **100% modern architecture** implemented

### Migration Results

| Metric               | Value     | Status      |
| -------------------- | --------- | ----------- |
| Data Integrity       | 100%      | ✅ Perfect  |
| System Downtime      | 0 minutes | ✅ Zero     |
| Accounts Migrated    | 4/4       | ✅ Complete |
| Audit Logs Preserved | 381/381   | ✅ Complete |
| Legacy Code Removed  | 100%      | ✅ Complete |
| Build Success        | ✅        | ✅ Passing  |

## API Endpoints Overview

### Public Endpoints

- `POST /accounts/register` - Account registration
- `POST /accounts/login` - Account authentication
- `POST /accounts/refresh-token` - Token refresh
- `POST /accounts/password-reset/request` - Request password reset
- `POST /accounts/password-reset/confirm` - Confirm password reset
- `GET /accounts/health` - Service health check

### Authenticated Endpoints

- `GET /accounts/profile` - Get account profile
- `PUT /accounts/profile` - Update account profile
- `POST /accounts/logout` - Logout current session
- `POST /accounts/logout-all` - Logout all devices
- `POST /accounts/verify-email` - Verify email address
- `GET /accounts/sessions` - Get active sessions
- `POST /accounts/entity` - Create account for entity
- `GET /accounts/entity/:type/:id` - Get account by entity

### Admin Endpoints

- `GET /accounts/admin/accounts` - List all accounts (paginated)
- `DELETE /accounts/admin/accounts` - Delete multiple accounts

## Error Handling

### Standard Error Response

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": "Additional context"
  },
  "timestamp": "2025-01-07T12:00:00.000Z"
}
```

### Common Status Codes

- `400` - Bad Request (invalid input)
- `401` - Unauthorized (invalid credentials)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found (resource not found)
- `409` - Conflict (resource already exists)
- `422` - Validation Error (input validation failed)
- `429` - Too Many Requests (rate limited)
- `500` - Internal Server Error

## Security Configuration

### Token Configuration

```javascript
{
  accessToken: {
    algorithm: 'RS256',
    expiresIn: '15m',
    httpOnly: true,
    secure: production,
    sameSite: 'strict'
  },
  refreshToken: {
    expiresIn: '7d',
    rotation: true,
    family: 'uuid',
    httpOnly: true,
    secure: production,
    sameSite: 'strict'
  }
}
```

### Rate Limiting

```javascript
{
  general: '100 requests per 15 minutes',
  auth: '20 requests per 15 minutes',
  login: '10 attempts per 15 minutes',
  passwordReset: '5 requests per 15 minutes'
}
```

## Development Guidelines

### Adding New Endpoints

1. **Define Route** in `account-routes.ts`
2. **Create Controller** in `account-controller.ts`
3. **Add Service Logic** in appropriate service file
4. **Create Validation Schema** in `account-validation.ts`
5. **Add Tests** for the new functionality
6. **Update Documentation** in this file

### RBAC Integration

1. **Define Permissions** in database
2. **Assign to Roles** via role_permissions table
3. **Check Permissions** in middleware or controller
4. **Test Access Control** with different roles

### Audit Logging

All significant actions are automatically logged via `auditLogMiddleware`:

- Account creation/updates
- Login/logout events
- Password changes
- Email verification
- Admin actions

## Troubleshooting

### Common Issues

1. **Token Expired**

   - Use refresh token endpoint to get new tokens
   - Check token expiration times

2. **Permission Denied**

   - Verify account has required role
   - Check role permissions in database

3. **Rate Limited**

   - Wait for rate limit window to reset
   - Consider implementing exponential backoff

4. **Session Issues**
   - Clear HTTP-only cookies
   - Re-authenticate to create new session

### Health Checks

```bash
# Service Health
GET /api/v1/accounts/health

# Database Connection
Check audit logs and session tables for recent activity

# Token Validation
POST /api/v1/accounts/refresh-token
```

## Future Enhancements

### Planned Features

- **OAuth Integration** - Social login providers
- **Multi-Factor Authentication** - 2FA/MFA support
- **Advanced RBAC** - Resource-level permissions
- **API Versioning** - Comprehensive version management
- **Rate Limit Customization** - Per-user rate limiting
- **Session Analytics** - Advanced session monitoring

### Performance Optimizations

- **Token Caching** - Redis integration for token storage
- **Session Cleanup** - Automated expired session removal
- **Query Optimization** - Database index optimization
- **Load Balancing** - Multi-instance session synchronization

## Support

For questions or issues with the authentication system:

1. **Check Documentation** - Comprehensive guides available
2. **Review Error Logs** - Detailed error information in responses
3. **Test Endpoints** - Use health check endpoint to verify service
4. **Contact Team** - Development team for technical support

---

**Last Updated**: January 7, 2025  
**Version**: 2.0.0 (Post-Migration)  
**Status**: ✅ Production Ready
