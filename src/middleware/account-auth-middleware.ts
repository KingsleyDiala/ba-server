import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { Request, Response, NextFunction } from "express";
import { Account } from "@prisma/client";
import { verifyAccessToken } from "../services/db/auth/token-service.js";
import {
  hasAccountRoles,
  hasAccountPermissions,
} from "../services/db/auth/role-service.js";
import { UnauthorizedError } from "./appError.js";
import { env } from "../config/env.js";

// Simple NextAuth.js token verification (you may need to adjust this based on your NextAuth config)
async function verifyNextAuthToken(token: string) {
  try {
    // NextAuth.js typically uses JWE (encrypted) tokens
    // This is a simplified verification - you might need to use jose library for JWE
    // For now, we'll try to decode it as a regular JWT (if NextAuth is configured that way)

    // If your NextAuth uses JWT strategy, you can verify with your NextAuth secret
    const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || env.JWT_SECRET;
    const decoded = jwt.verify(token, NEXTAUTH_SECRET) as any;

    return {
      sub: decoded.sub,
      email: decoded.email,
      id: decoded.sub,
      entity_type: "USER", // Default for NextAuth users
      entity_id: decoded.sub,
    };
  } catch (error) {
    // If JWT verification fails, the token might be JWE encrypted
    // You would need to use the jose library to decrypt JWE tokens
    throw new Error("NextAuth token verification failed");
  }
}

export interface AccountAuthRequest extends Request {
  user: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
  };
  account?: Account;
  session?: any;
  token?: string;
}

// Account-based authentication middleware
export const authenticateAccount = expressAsyncHandler(
  async (req: AccountAuthRequest, _res: Response, next: NextFunction) => {
    let token: string | undefined;

    // Extract access token from cookies or Authorization header
    if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    } else if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    } else if (req.cookies?.["next-auth.session-token"]) {
      // Handle NextAuth.js session tokens
      const nextAuthToken = req.cookies["next-auth.session-token"];
      try {
        // For NextAuth.js tokens, we need to verify them differently
        // This is a simplified approach - you might need to adjust based on your NextAuth config
        const decoded = await verifyNextAuthToken(nextAuthToken);
        if (decoded) {
          // Create a mock session for NextAuth users
          req.user = {
            id: decoded.sub || decoded.id,
            email: decoded.email,
            entity_type: decoded.entity_type || "USER",
            entity_id: decoded.entity_id || decoded.sub || decoded.id,
          };
          req.token = nextAuthToken;
          if (process.env.NODE_ENV === "development") {
            console.log("✅ NextAuth.js token verified for a user.");
          }
          return next();
        }
      } catch (error) {
        // Fall through to the "no token" error below
      }
    }

    if (!token) {
      throw new UnauthorizedError("Not authorized. No Access Token.");
    }

    try {
      // Verify access token and get session/account data
      const { payload, session, account } = await verifyAccessToken(token);

      // Set user info for controllers
      req.user = {
        id: payload.account_id,
        email: payload.email,
        entity_type: payload.entity_type,
        entity_id: payload.entity_id,
      };
      req.account = account;
      req.session = session;
      req.token = token;

      next();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError("Not authorized. Invalid Access Token.");
    }
  }
);

// Legacy user-based authentication (for backward compatibility)
export const protect = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    let token: string | undefined;

    // Extract token from cookies or Authorization header
    if (req.cookies?.jwt) {
      token = req.cookies.jwt;
    } else if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      throw new UnauthorizedError("Not authorized. No Token.");
    }

    try {
      // Verify JWT
      const decoded = jwt.verify(token, env.JWT_SECRET) as any;

      // Check if token is expired
      if (decoded.exp && decoded.exp * 1000 < Date.now()) {
        throw new UnauthorizedError("Not authorized. Expired Token.");
      }

      // For legacy support - check if this is an account-based token
      if (decoded.account_id) {
        // This is a modern account-based token, handle it properly
        try {
          const { payload, session, account } = await verifyAccessToken(token);

          // Set user info for controllers (modern format)
          (req as any).user = {
            id: payload.account_id,
            email: payload.email,
            entity_type: payload.entity_type,
            entity_id: payload.entity_id,
          };
          (req as any).account = account;
          (req as any).session = session;
          (req as any).token = token;

          return next();
        } catch (error) {
          throw new UnauthorizedError("Not authorized. Invalid Account Token.");
        }
      } else {
        // Legacy user-based token
        const { getUserService } = await import(
          "../services/db/auth/userService.js"
        );
        const user = await getUserService({ id: decoded.userId });

        if (!user) {
          throw new UnauthorizedError("Not authorized. User not found.");
        }

        // Set user for controllers (legacy format)
        (req as any).user = user;
        next();
      }
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError("Not authorized. Invalid Token.");
    }
  }
);

// Check if user has specific roles
export const requireRoles = (...args: any[]) => {
  // Handle both array and individual arguments
  let roles: string[];
  if (args.length === 1 && Array.isArray(args[0])) {
    // Called with array: requireRoles(["ADMIN", "USER"])
    roles = args[0];
  } else {
    // Called with individual args: requireRoles("ADMIN", "USER")
    roles = args as string[];
  }

  return expressAsyncHandler(
    async (req: AccountAuthRequest, _res: Response, next: NextFunction) => {
      const account = req.account;

      if (!account) {
        throw new UnauthorizedError("Account not found in request");
      }

      const hasRoles = await hasAccountRoles(account.id, roles);

      if (!hasRoles) {
        throw new UnauthorizedError(
          `Access denied. Required roles: ${roles.join(", ")}`
        );
      }

      next();
    }
  );
};

// Alias for requireRoles (for backward compatibility)
export const authorizeAccountRoles = requireRoles;

// Check if user has specific permissions
export const requirePermissions = (...args: any[]) => {
  // Handle both array and individual arguments
  let permissions: string[];
  if (args.length === 1 && Array.isArray(args[0])) {
    // Called with array: requirePermissions(["PERM1", "PERM2"])
    permissions = args[0];
  } else {
    // Called with individual args: requirePermissions("PERM1", "PERM2")
    permissions = args as string[];
  }

  return expressAsyncHandler(
    async (req: AccountAuthRequest, _res: Response, next: NextFunction) => {
      const account = req.account;

      if (!account) {
        throw new UnauthorizedError("Account not found in request");
      }

      const hasPermissions = await hasAccountPermissions(
        account.id,
        permissions
      );

      if (!hasPermissions) {
        throw new UnauthorizedError(
          `Access denied. Required permissions: ${permissions.join(", ")}`
        );
      }

      next();
    }
  );
};

// Alias for requirePermissions (for backward compatibility)
export const authorizeAccountPermissions = requirePermissions;

// Check if user is an admin
export const requireAdmin = requireRoles(["ADMIN"]);

// Check if user is a super admin
export const requireSuperAdmin = requireRoles(["SUPER_ADMIN"]);

// Check if user can manage fahrschule
export const requireFahrschuleAccess = requirePermissions([
  "MANAGE_FAHRSCHULE",
  "VIEW_FAHRSCHULE",
]);

// Helper middleware to add device ID to request if not present
export const ensureDeviceId = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.headers["x-device-id"]) {
      // Generate a simple device ID based on user agent and IP
      const userAgent = req.get("User-Agent") || "unknown";
      const ip = req.ip || "unknown";
      const crypto = await import("crypto");

      const deviceId = crypto
        .createHash("md5")
        .update(`${userAgent}-${ip}`)
        .digest("hex");

      req.headers["x-device-id"] = deviceId;
    }
    next();
  }
);

// Export authenticate as an alias for authenticateAccount (for backward compatibility)
export const authenticate = authenticateAccount;
