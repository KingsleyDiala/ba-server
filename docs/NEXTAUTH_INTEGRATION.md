# NextAuth Integration Middleware

This middleware enables seamless integration between your Express.js API server and Next.js applications using NextAuth.js for authentication.

## Overview

The `decryptNextAuthToken` middleware intercepts NextAuth session tokens and extracts custom tokens (accessToken, refreshToken) that were stored during the authentication flow. This allows your API to authenticate requests from NextAuth-enabled frontend applications while maintaining fallback support for direct API calls.

## Installation

The middleware is already included in your project. No additional packages are required unless you need JWE (JSON Web Encryption) support, which requires the `jose` library.

```bash
# Optional: For JWE support
pnpm add jose
```

## Environment Variables

Add the following environment variable to your `.env` file:

```env
NEXTAUTH_SECRET=your_nextauth_secret_here
```

**Important:** This must be the same secret used in your NextAuth.js configuration.

## Usage

### Method 1: Apply to Specific Routes

```typescript
import { decryptNextAuthToken } from "../middleware/nextauth-middleware.js";
import { authenticateAccount } from "../middleware/account-auth-middleware.js";

// Apply to individual routes
router.get(
  "/profile",
  decryptNextAuthToken, // First: decrypt NextAuth tokens
  authenticateAccount, // Second: authenticate using decrypted tokens
  getAccountProfile // Finally: execute controller
);
```

### Method 2: Apply to Route Groups

```typescript
// Apply to all routes under /protected
router.use("/protected", decryptNextAuthToken);

router.get("/protected/profile", authenticateAccount, getAccountProfile);
router.put("/protected/profile", authenticateAccount, updateAccountProfile);
```

### Method 3: Apply Globally (Recommended)

In your `server.ts` or main app file:

```typescript
import { decryptNextAuthToken } from "./middleware/nextauth-middleware.js";

// Apply globally - all routes will support NextAuth tokens
app.use(decryptNextAuthToken);

// Your existing routes automatically gain NextAuth support
app.use("/api/accounts", accountRoutes);
app.use("/api/admin", adminRoutes);
```

## How It Works

1. **Token Detection**: The middleware checks for NextAuth session cookie:
   - Development (HTTP): `next-auth.session-token`
   - Production (HTTPS): `__Secure-next-auth.session-token`
2. **Token Decryption**: Decrypts the NextAuth token using your NEXTAUTH_SECRET
3. **Token Extraction**: Extracts `accessToken`, `refreshToken`, and `account` from the decrypted payload
4. **Request Enhancement**: Adds the extracted tokens to the request object
5. **Fallback Support**: If no NextAuth token is found, the standard authentication middleware takes over

## NextAuth Configuration

In your Next.js application, configure NextAuth to store your custom tokens:

```javascript
// pages/api/auth/[...nextauth].js or app/api/auth/[...nextauth]/route.js
import NextAuth from "next-auth";

export default NextAuth({
  callbacks: {
    async jwt({ token, user, account }) {
      if (account && user) {
        // Store your custom tokens in the JWT
        token.accessToken = user.accessToken; // From your backend login
        token.refreshToken = user.refreshToken; // From your backend login
        token.account = {
          id: user.id,
          email: user.email,
          entity_type: user.entity_type,
          entity_id: user.entity_id,
        };
      }
      return token;
    },
    async session({ session, token }) {
      // Include custom tokens in the session
      session.accessToken = token.accessToken;
      session.refreshToken = token.refreshToken;
      session.account = token.account;
      return session;
    },
  },
  // ... other NextAuth configuration
});
```

## Frontend Usage

In your Next.js application, you can make authenticated requests without manually handling tokens:

```typescript
// The NextAuth session cookie is automatically sent with requests
const response = await fetch("/api/accounts/profile", {
  credentials: "include", // Important: include cookies
});
```

## Request Object Enhancement

After the middleware runs, your request object will have these additional properties:

```typescript
interface NextAuthRequest extends Request {
  accessToken?: string; // Extracted from NextAuth token
  refreshToken?: string; // Extracted from NextAuth token
  userAccount?: any; // Extracted account information
  isNextAuthRequest?: boolean; // Flag indicating NextAuth origin
}
```

## Error Handling

The middleware includes robust error handling:

- **Invalid Tokens**: Logged but don't break the request flow
- **Missing Secret**: Warning logged, middleware skips processing
- **Malformed Tokens**: Gracefully handled with fallback to standard auth

## Security Considerations

1. **Same Secret**: Ensure NEXTAUTH_SECRET matches your NextAuth configuration
2. **Token Validation**: The middleware validates token signatures
3. **Fallback Security**: Standard authentication still works for non-NextAuth requests
4. **Cookie Security**: Ensure your NextAuth cookies are configured with appropriate security flags

## Debugging

Enable debug logging in development:

```env
NODE_ENV=development
```

You'll see console messages indicating successful token decryption and authentication flows.

## Advanced: JWE Support

For applications using JWE (encrypted tokens) instead of JWT, use the advanced middleware:

```typescript
import { decryptNextAuthTokenAdvanced } from "../middleware/nextauth-middleware.js";

// Note: Requires 'jose' library installation
router.use(decryptNextAuthTokenAdvanced);
```

## Troubleshooting

### Common Issues

1. **"No Access Token" Error**: Ensure NextAuth is configured to store custom tokens
2. **Token Verification Failed**: Check that NEXTAUTH_SECRET matches NextAuth config
3. **Middleware Not Working**: Verify middleware order (NextAuth middleware should come before auth middleware)

### Verification Steps

1. Check that NextAuth session cookie is present in requests:
   - Development: `next-auth.session-token`
   - Production: `__Secure-next-auth.session-token`
2. Verify NEXTAUTH_SECRET environment variable is set
3. Confirm NextAuth callbacks are storing custom tokens
4. Test with development logging enabled

## Migration Guide

If you're adding this to an existing application:

1. Add the NextAuth middleware to your routes
2. Update your NextAuth configuration to store custom tokens
3. Test that existing non-NextAuth authentication still works
4. Gradually migrate frontend calls to use NextAuth sessions

## Examples

See `nextauth-integration-example.ts` for comprehensive usage examples and patterns.
