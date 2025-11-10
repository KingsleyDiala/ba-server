# Production Deployment Guide

## Authentication Cookie Configuration for Cross-Origin Requests

### Overview

This backend is configured to work with cross-origin requests from frontend applications (e.g., Vercel-hosted Next.js apps). The authentication system uses HTTP-only cookies with specific security configurations for production.

---

## Cookie Configuration

### Production Settings (Cross-Origin)

When `NODE_ENV=production`, cookies are set with the following attributes:

```javascript
{
  httpOnly: true,           // Prevents JavaScript access (XSS protection)
  secure: true,             // Requires HTTPS (mandatory for sameSite='none')
  sameSite: 'none',         // Allows cross-origin cookie sending
  path: '/',                // Available across all routes
  maxAge: <varies>,         // Access token: 15min, Refresh token: 6h
  domain: <optional>        // Optional domain for subdomain sharing
}
```

### Development Settings (Same-Origin)

When `NODE_ENV=development`, cookies use stricter settings for localhost:

```javascript
{
  httpOnly: true,
  secure: false,            // Allows HTTP (localhost)
  sameSite: 'strict',       // Strict same-site enforcement
  path: '/',
  maxAge: <varies>
}
```

---

## CORS Configuration

### Allowed Origins

Set via `CORS_ORIGINS` environment variable (comma-separated):

```env
CORS_ORIGINS=https://your-frontend.vercel.app,https://www.your-domain.com
```

### CORS Headers

The following headers are automatically configured:

- **Access-Control-Allow-Origin**: Matches exact frontend origin (not `*`)
- **Access-Control-Allow-Credentials**: `true` (required for cookies)
- **Access-Control-Allow-Methods**: `GET,HEAD,PUT,PATCH,POST,DELETE`
- **Access-Control-Expose-Headers**: `Set-Cookie, set-cookie` (exposes cookies to frontend)
- **Access-Control-Allow-Headers**: Standard headers including `Authorization`, `X-Device-Id`

---

## Cookie Types

### 1. accessToken

- **Purpose**: Short-lived authentication token
- **Duration**: 15 minutes
- **Usage**: Included in all authenticated requests
- **Refresh**: Automatically refreshed via refresh token

### 2. refreshToken

- **Purpose**: Long-lived token for access token renewal
- **Duration**: 6 hours
- **Usage**: Used to obtain new access tokens
- **Security**: Rotated on each use, family tracking for security

### 3. deviceId

- **Purpose**: Device fingerprint for session tracking
- **Duration**: 6 hours (same as refresh token)
- **Usage**: Enhanced security and multi-device session management

---

## Environment Variables Required

### Essential Configuration

```env
# Server
NODE_ENV=production
PORT=8000

# Database
DATABASE_URL=postgresql://...
DB_USER=...
DB_PASSWORD=...
DB_HOST=...
DB_PORT=5432
DB_NAME=...

# Security
JWT_SECRET=<your-secret-key-min-32-chars>
NEXTAUTH_SECRET=<your-nextauth-secret>

# CORS - CRITICAL FOR PRODUCTION
CORS_ORIGINS=https://your-frontend.vercel.app,https://www.your-domain.com

# AWS S3 (for file uploads)
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=...
AWS_S3_BUCKET_NAME=...
AWS_S3_PRIVATE_BUCKET_NAME=...

# Email (SendGrid)
SENDGRID_API_KEY=...
SENDGRID_SENDER_EMAIL=...
SENDGRID_RESET_PASSWORD_TEMPLATE_ID=...

# Frontend URL
CLIENT_URL=https://your-frontend.vercel.app
```

---

## Frontend Configuration

### 1. Axios/Fetch Configuration

Ensure your frontend includes credentials in requests:

#### Axios

```javascript
import axios from "axios";

const api = axios.create({
  baseURL: "https://your-backend-api.com",
  withCredentials: true, // CRITICAL: Include cookies in cross-origin requests
  headers: {
    "Content-Type": "application/json",
  },
});

export default api;
```

#### Fetch API

```javascript
fetch("https://your-backend-api.com/api/endpoint", {
  method: "POST",
  credentials: "include", // CRITICAL: Include cookies
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify(data),
});
```

### 2. Next.js Configuration (if applicable)

For Next.js API routes or server-side requests:

```javascript
// next.config.js
module.exports = {
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Credentials", value: "true" },
          { key: "Access-Control-Allow-Origin", value: process.env.NEXT_PUBLIC_API_URL },
        ],
      },
    ];
  },
};
```

---

## Vercel Deployment Checklist

### Backend (This API)

- [ ] Set `NODE_ENV=production` in Vercel environment variables
- [ ] Add all frontend domains to `CORS_ORIGINS`
- [ ] Ensure `JWT_SECRET` is set (minimum 32 characters)
- [ ] Configure database connection string
- [ ] Set up AWS credentials for S3
- [ ] Configure SendGrid API key
- [ ] Set `CLIENT_URL` to your frontend domain

### Frontend

- [ ] Set `withCredentials: true` in Axios/Fetch
- [ ] Configure API base URL to point to backend
- [ ] Ensure HTTPS is enabled (required for `sameSite='none'`)
- [ ] Add backend domain to allowed origins (if applicable)

---

## Testing Cross-Origin Cookie Behavior

### 1. Verify Cookie Attributes

After login, check browser DevTools → Application/Storage → Cookies:

```headers
Name: accessToken
Value: <jwt-token>
Domain: <backend-domain>
Path: /
Expires: <15 minutes from now>
HttpOnly: ✓
Secure: ✓
SameSite: None
```

### 2. Verify CORS Headers

Check Network tab for login request response headers:

```headers
Access-Control-Allow-Origin: https://your-frontend.vercel.app
Access-Control-Allow-Credentials: true
Access-Control-Expose-Headers: Set-Cookie, set-cookie
Set-Cookie: accessToken=...; HttpOnly; Secure; SameSite=None
Set-Cookie: refreshToken=...; HttpOnly; Secure; SameSite=None
Set-Cookie: deviceId=...; HttpOnly; Secure; SameSite=None
```

### 3. Test Authentication Flow

1. **Login**: POST to `/api/account/login`
   - Check that cookies are set in browser
   - Verify `Set-Cookie` headers in response

2. **Authenticated Request**: GET to `/api/account/profile`
   - Verify cookies are sent in request
   - Check `Cookie` header contains `accessToken`

3. **Token Refresh**: POST to `/api/account/refresh`
   - Verify new tokens are issued
   - Check that old refresh token is rotated

---

## Troubleshooting

### Issue: Cookies Not Being Set

**Symptoms**: Login successful but no cookies in browser

**Causes**:

1. `sameSite='strict'` in production (should be `'none'`)
2. Missing `withCredentials: true` in frontend
3. Backend domain not in `CORS_ORIGINS`
4. HTTPS not enabled (required for `sameSite='none'`)

**Solutions**:

- ✅ Verify `NODE_ENV=production` is set
- ✅ Check `CORS_ORIGINS` includes exact frontend domain
- ✅ Ensure frontend uses `withCredentials: true`
- ✅ Confirm both frontend and backend use HTTPS

### Issue: Cookies Set But Not Sent in Subsequent Requests

**Symptoms**: Cookies visible in browser but not sent with requests

**Causes**:

1. Missing `withCredentials: true` in frontend requests
2. Domain mismatch between cookie and request
3. Path restrictions on cookies

**Solutions**:

- ✅ Add `withCredentials: true` to ALL API requests
- ✅ Verify cookie domain matches backend domain
- ✅ Check cookie path is `/` (default in our setup)

### Issue: CORS Errors

**Symptoms**: `Access-Control-Allow-Origin` errors in console

**Causes**:

1. Frontend origin not in `CORS_ORIGINS`
2. Wildcard (`*`) used instead of exact origin
3. Missing `Access-Control-Allow-Credentials: true`

**Solutions**:

- ✅ Add exact frontend URL to `CORS_ORIGINS`
- ✅ Never use `*` with credentials
- ✅ Verify backend CORS configuration includes `credentials: true`

### Issue: 401 Unauthorized After Some Time

**Symptoms**: Authenticated requests fail after 15 minutes

**Cause**: Access token expired, refresh token mechanism not working

**Solutions**:

- ✅ Implement automatic token refresh in frontend
- ✅ Use refresh token endpoint before access token expires
- ✅ Handle 401 errors by attempting token refresh

---

## Security Best Practices

### 1. Never Expose Secrets

- ❌ Never commit `.env` files
- ❌ Never log tokens or cookies
- ✅ Use environment variables for all secrets
- ✅ Use different secrets for dev/staging/production

### 2. Cookie Security

- ✅ Always use `httpOnly: true` (prevents XSS)
- ✅ Always use `secure: true` in production (requires HTTPS)
- ✅ Use `sameSite: 'none'` only for cross-origin requests
- ✅ Set appropriate `maxAge` (short for access, longer for refresh)

### 3. CORS Configuration

- ✅ List exact allowed origins (never use `*` with credentials)
- ✅ Only enable credentials when necessary
- ✅ Limit allowed methods and headers
- ✅ Regularly audit allowed origins

### 4. Token Management

- ✅ Keep access tokens short-lived (15 minutes)
- ✅ Rotate refresh tokens on each use
- ✅ Implement token family tracking
- ✅ Revoke all tokens on logout
- ✅ Implement device tracking for security

---

## Additional Resources

- **Main Documentation**: See `/docs/COMPLETE_SYSTEM_DOCUMENTATION.md`
- **API Routes**: See `/docs/api/routes/accounts.md`
- **NextAuth Integration**: See `/docs/NEXTAUTH_INTEGRATION.md`
- **i18n Support**: See `/docs/I18N_IMPLEMENTATION.md`

---

## Support

If you encounter issues not covered in this guide:

1. Check browser console for CORS/cookie errors
2. Verify environment variables are set correctly
3. Test with browser DevTools Network tab
4. Review backend logs for authentication errors
5. Ensure both frontend and backend use HTTPS in production

For development team: Review the token service implementation in:

- `/src/services/db/auth/token-service.ts` (cookie configuration)
- `/src/utils/server.ts` (CORS configuration)
- `/src/config/env.ts` (environment variables)
