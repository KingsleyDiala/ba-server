# Account Authentication API Documentation

## Overview

This document provides comprehensive documentation for the Account Authentication API. The API implements a modern account-based authentication system with Role-Based Access Control (RBAC), secure session management, and comprehensive audit logging.

**Base URL**: `/api/v1/accounts`

**Authentication**: JWT-based with refresh token rotation

**Content Type**: `application/json`

## Table of Contents

- [Authentication Endpoints](#authentication-endpoints)
- [Profile Management](#profile-management)
- [Session Management](#session-management)
- [Password Management](#password-management)
- [Entity Management](#entity-management)
- [Admin Endpoints](#admin-endpoints)
- [Utility Endpoints](#utility-endpoints)
- [Error Responses](#error-responses)
- [Security](#security)

---

## Authentication Endpoints

### Register Account

**Endpoint:** `POST /api/v1/accounts/register`

**Access:** Public

**Description:** Creates a new account with polymorphic entity support.

**Request Body:**

```json
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "entity_type": "USER",
  "entity_id": "user_12345"
}
```

**Request Validation:**

- `email`: Valid email format, max 100 characters
- `password`: Min 8 characters, must contain uppercase, lowercase, number, and special character
- `entity_type`: Must be `USER`, `STUDENT`, or `INSTRUCTOR`
- `entity_id`: Required string identifier

**Response (201 Created):**

```json
{
  "success": true,
  "message": "Account created successfully",
  "data": {
    "id": "clh1234567890",
    "email": "user@example.com",
    "entity_type": "USER",
    "entity_id": "user_12345",
    "is_active": true,
    "email_verified": false,
    "created_at": "2025-01-07T12:00:00.000Z"
  }
}
```

**Error Responses:**

- `400`: Invalid input data
- `409`: Email already exists

---

### Login Account

**Endpoint:** `POST /api/v1/accounts/login`

**Access:** Public

**Description:** Authenticates an account and creates a new session with device tracking.

**Request Body:**

```json
{
  "email": "user@example.com",
  "password": "SecurePass123!"
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "account": {
      "id": "clh1234567890",
      "email": "user@example.com",
      "entity_type": "USER",
      "entity_id": "user_12345",
      "is_active": true,
      "email_verified": true,
      "last_login_at": "2025-01-07T12:00:00.000Z"
    },
    "session": {
      "id": "session_12345",
      "expires_at": "2025-01-07T12:15:00.000Z",
      "device_id": "device_fingerprint_hash"
    }
  }
}
```

**Cookies Set:**

- `accessToken`: HTTP-only, 15 minutes expiration
- `refreshToken`: HTTP-only, 7 days expiration

**Error Responses:**

- `400`: Invalid input data
- `401`: Invalid credentials
- `429`: Too many login attempts

---

### Logout Account

**Endpoint:** `POST /api/v1/accounts/logout`

**Access:** Authenticated (Account)

**Description:** Logs out the current session and revokes tokens.

**Request Body:** None

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

**Cookies Cleared:**

- `accessToken`: Removed
- `refreshToken`: Removed

---

### Logout All Devices

**Endpoint:** `POST /api/v1/accounts/logout-all`

**Access:** Authenticated (Account)

**Description:** Revokes all sessions across all devices for the account.

**Request Body:** None

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Logged out from all devices successfully",
  "data": {
    "sessions_revoked": 3
  }
}
```

---

### Refresh Token

**Endpoint:** `POST /api/v1/accounts/refresh-token`

**Access:** Public (Requires valid refresh token cookie)

**Description:** Generates new access and refresh tokens using token rotation.

**Request Body:** None (Uses refresh token from cookie)

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Tokens refreshed successfully",
  "data": {
    "expires_at": "2025-01-07T12:15:00.000Z"
  }
}
```

**Cookies Updated:**

- `accessToken`: New token, 15 minutes expiration
- `refreshToken`: New token, 7 days expiration

**Error Responses:**

- `401`: Invalid or expired refresh token
- `403`: Token family compromised

---

## Profile Management

### Get Account Profile

**Endpoint:** `GET /api/v1/accounts/profile`

**Access:** Authenticated

**Description:** Retrieves the current account profile with roles and relationships.

**Request Body:** None

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "id": "clh1234567890",
    "email": "user@example.com",
    "entity_type": "USER",
    "entity_id": "user_12345",
    "is_active": true,
    "email_verified": true,
    "email_verified_at": "2025-01-07T10:00:00.000Z",
    "last_login_at": "2025-01-07T12:00:00.000Z",
    "created_at": "2025-01-06T10:00:00.000Z",
    "roles": [
      {
        "id": "role_123",
        "role": {
          "id": "role_user",
          "name": "USER",
          "description": "Standard user role"
        }
      }
    ]
  }
}
```

---

### Update Account Profile

**Endpoint:** `PUT /api/v1/accounts/profile`

**Access:** Authenticated

**Description:** Updates account profile information, including email and password changes.

**Request Body:**

```json
{
  "email": "newemail@example.com",
  "current_password": "CurrentPass123!",
  "new_password": "NewSecurePass123!"
}
```

**Request Validation:**

- `email`: Optional, valid email format
- `current_password`: Required if changing password
- `new_password`: Optional, same validation as registration

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "id": "clh1234567890",
    "email": "newemail@example.com",
    "updated_at": "2025-01-07T12:05:00.000Z"
  }
}
```

**Error Responses:**

- `400`: Invalid input data
- `401`: Incorrect current password
- `409`: Email already exists

---

## Session Management

### Get Active Sessions

**Endpoint:** `GET /api/v1/accounts/sessions`

**Access:** Authenticated

**Description:** Retrieves all active sessions for the current account across all devices.

**Request Body:** None

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "sessions": [
      {
        "id": "session_12345",
        "device_id": "device_hash_1",
        "ip_address": "192.168.1.100",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2025-01-07T12:00:00.000Z",
        "expires_at": "2025-01-07T12:15:00.000Z",
        "is_current": true
      },
      {
        "id": "session_67890",
        "device_id": "device_hash_2",
        "ip_address": "192.168.1.101",
        "user_agent": "Mozilla/5.0...",
        "created_at": "2025-01-07T11:00:00.000Z",
        "expires_at": "2025-01-07T11:15:00.000Z",
        "is_current": false
      }
    ],
    "device_sessions": [
      {
        "id": "device_session_1",
        "device_id": "device_hash_1",
        "device": "iPhone",
        "browser": "Safari",
        "os": "iOS",
        "city": "Berlin",
        "country": "Germany",
        "last_login_at": "2025-01-07T12:00:00.000Z"
      }
    ]
  }
}
```

---

## Password Management

### Request Password Reset

**Endpoint:** `POST /api/v1/accounts/password-reset/request`

**Access:** Public

**Rate Limited:** 5 requests per 15 minutes

**Description:** Initiates password reset process by sending reset token to email.

**Request Body:**

```json
{
  "email": "user@example.com"
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "message": "If an account with this email exists, a password reset link has been sent"
}
```

**Note:** Always returns success to prevent email enumeration attacks.

---

### Confirm Password Reset

**Endpoint:** `POST /api/v1/accounts/password-reset/confirm`

**Access:** Public

**Rate Limited:** 5 requests per 15 minutes

**Description:** Completes password reset using the token from email.

**Request Body:**

```json
{
  "token": "reset_token_from_email",
  "new_password": "NewSecurePass123!"
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Password reset successfully"
}
```

**Error Responses:**

- `400`: Invalid or expired token
- `400`: Invalid password format

---

## Email Verification

### Verify Email

**Endpoint:** `POST /api/v1/accounts/verify-email`

**Access:** Authenticated

**Description:** Verifies account email address using verification token.

**Request Body:**

```json
{
  "token": "email_verification_token"
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Email verified successfully",
  "data": {
    "email_verified": true,
    "email_verified_at": "2025-01-07T12:10:00.000Z"
  }
}
```

---

## Entity Management

### Create Account for Entity

**Endpoint:** `POST /api/v1/accounts/entity`

**Access:** Authenticated

**Description:** Creates a new account linked to a specific entity (admin function).

**Request Body:**

```json
{
  "email": "entity@example.com",
  "password": "SecurePass123!",
  "entity_type": "STUDENT",
  "entity_id": "student_98765"
}
```

**Response (201 Created):**

```json
{
  "success": true,
  "message": "Account created for entity successfully",
  "data": {
    "id": "clh0987654321",
    "email": "entity@example.com",
    "entity_type": "STUDENT",
    "entity_id": "student_98765",
    "created_at": "2025-01-07T12:15:00.000Z"
  }
}
```

---

### Get Account by Entity

**Endpoint:** `GET /api/v1/accounts/entity/:entity_type/:entity_id`

**Access:** Authenticated

**Description:** Retrieves account information for a specific entity.

**Parameters:**

- `entity_type`: `USER`, `STUDENT`, or `INSTRUCTOR`
- `entity_id`: Entity identifier

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "id": "clh0987654321",
    "email": "entity@example.com",
    "entity_type": "STUDENT",
    "entity_id": "student_98765",
    "is_active": true,
    "email_verified": false,
    "created_at": "2025-01-07T12:15:00.000Z"
  }
}
```

**Error Responses:**

- `404`: Account not found for entity

---

## Admin Endpoints

### Get All Accounts

**Endpoint:** `GET /api/v1/accounts/admin/accounts`

**Access:** Authenticated (Admin)

**Description:** Retrieves paginated list of all accounts with filtering options.

**Query Parameters:**

- `page`: Page number (default: 1)
- `limit`: Items per page (default: 10, max: 100)
- `entity_type`: Filter by entity type
- `is_active`: Filter by active status
- `email_verified`: Filter by email verification status

**Example:** `GET /api/v1/accounts/admin/accounts?page=1&limit=20&entity_type=USER&is_active=true`

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "accounts": [
      {
        "id": "clh1234567890",
        "email": "user1@example.com",
        "entity_type": "USER",
        "entity_id": "user_12345",
        "is_active": true,
        "email_verified": true,
        "created_at": "2025-01-06T10:00:00.000Z",
        "last_login_at": "2025-01-07T12:00:00.000Z"
      }
    ],
    "pagination": {
      "current_page": 1,
      "total_pages": 5,
      "total_items": 87,
      "items_per_page": 20,
      "has_next": true,
      "has_prev": false
    }
  }
}
```

---

### Delete Accounts

**Endpoint:** `DELETE /api/v1/accounts/admin/accounts`

**Access:** Authenticated (Admin)

**Description:** Soft deletes multiple accounts by setting deleted_at timestamp.

**Request Body:**

```json
{
  "account_ids": ["clh1234567890", "clh0987654321"]
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Accounts deleted successfully",
  "data": {
    "deleted_count": 2,
    "deleted_accounts": [
      {
        "id": "clh1234567890",
        "email": "user1@example.com",
        "deleted_at": "2025-01-07T12:20:00.000Z"
      },
      {
        "id": "clh0987654321",
        "email": "user2@example.com",
        "deleted_at": "2025-01-07T12:20:00.000Z"
      }
    ]
  }
}
```

---

## Utility Endpoints

### Health Check

**Endpoint:** `GET /api/v1/accounts/health`

**Access:** Public

**Description:** Returns service health status.

**Response (200 OK):**

```json
{
  "success": true,
  "message": "Account authentication service is healthy",
  "timestamp": "2025-01-07T12:25:00.000Z"
}
```

---

## Error Responses

### Standard Error Format

All error responses follow this format:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": "Additional error details (optional)"
  },
  "timestamp": "2025-01-07T12:30:00.000Z"
}
```

### Common Error Codes

- `400 Bad Request`: Invalid input data
- `401 Unauthorized`: Invalid or missing authentication
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Resource not found
- `409 Conflict`: Resource already exists
- `422 Unprocessable Entity`: Validation errors
- `429 Too Many Requests`: Rate limit exceeded
- `500 Internal Server Error`: Server error

### Validation Error Format

For validation errors (422):

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "validation_errors": [
      {
        "field": "email",
        "message": "Please provide a valid email address"
      },
      {
        "field": "password",
        "message": "Password must be at least 8 characters long"
      }
    ]
  }
}
```

---

## Security

### Authentication Flow

1. **Login**: User provides credentials
2. **Session Creation**: Server creates session and device tracking
3. **Token Issuance**: JWT access token (15 min) and refresh token (7 days)
4. **Token Storage**: HTTP-only secure cookies
5. **Token Refresh**: Automatic rotation using refresh token
6. **Session Management**: Track across multiple devices

### Security Features

- **Password Security**: Bcrypt hashing with salt rounds
- **JWT Tokens**: Signed with RS256 algorithm
- **Token Rotation**: Refresh tokens are rotated on each use
- **Rate Limiting**: Login attempts and password reset requests
- **Device Fingerprinting**: Enhanced security tracking
- **Audit Logging**: All actions logged with IP and user agent
- **CORS Protection**: Configurable CORS policies
- **Input Validation**: Comprehensive Zod validation
- **SQL Injection Protection**: Prisma ORM with parameterized queries

### Cookie Security

```javascript
{
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 15 * 60 * 1000, // 15 minutes for access token
  path: '/'
}
```

### Rate Limiting

- **General API**: 100 requests per 15 minutes per IP
- **Authentication**: 20 requests per 15 minutes per IP
- **Password Reset**: 5 requests per 15 minutes per IP
- **Login**: 10 attempts per 15 minutes per IP

---

## RBAC (Role-Based Access Control)

### Role Structure

```json
{
  "role": {
    "id": "role_user",
    "name": "USER",
    "description": "Standard user role",
    "permissions": [
      {
        "id": "perm_read_profile",
        "name": "READ_PROFILE",
        "description": "Can read own profile"
      }
    ]
  }
}
```

### Permission Checking

The system automatically checks permissions based on:

- Account roles
- Route permissions
- Resource ownership
- Entity relationships

### Audit Trail

All actions are logged with:

```json
{
  "id": "audit_12345",
  "account_id": "clh1234567890",
  "action": "LOGIN_SUCCESS",
  "entity": "Account",
  "entity_id": "clh1234567890",
  "ip_address": "192.168.1.100",
  "user_agent": "Mozilla/5.0...",
  "created_at": "2025-01-07T12:00:00.000Z"
}
```
