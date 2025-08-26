import expressAsyncHandler from "express-async-handler";
import { Request, Response, NextFunction } from "express";
import { Account } from "@prisma/client";
import { verifyAccessToken } from "../services/db/auth/token-service.js";
import { hasAccountRoles, hasAccountPermissions } from "../services/db/auth/role-service.js";
import { UnauthorizedError } from "./appError.js";
import { NextAuthRequest, getNextAuthSessionToken } from "./nextauth-middleware.js";

export interface AccountAuthRequest extends NextAuthRequest {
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

    // Priority 1: Check if NextAuth decrypted an access token
    if (req.isNextAuthRequest && req.accessToken) {
      token = req.accessToken;
    }
    // Priority 2: Extract access token from cookies or Authorization header (fallback)
    else if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    } else if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }
    // Priority 3: Check if NextAuth middleware already extracted user data
    else if (req.isNextAuthRequest && req.userAccount) {
      // NextAuth middleware already processed the session and extracted user data
      req.user = {
        id: req.userAccount.id,
        email: req.userAccount.email,
        entity_type: "USER", // Default for NextAuth users
        entity_id: req.userAccount.id,
      };
      // Check for both development and production NextAuth cookie names
      req.token = getNextAuthSessionToken(req.cookies);
      return next();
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
        throw new UnauthorizedError(`Access denied. Required roles: ${roles.join(", ")}`);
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

      const hasPermissions = await hasAccountPermissions(account.id, permissions);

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
export const requireFahrschuleAccess = requirePermissions(["MANAGE_FAHRSCHULE", "VIEW_FAHRSCHULE"]);

// Helper middleware to add device ID to request if not present
export const ensureDeviceId = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.headers["x-device-id"]) {
      // Generate a simple device ID based on user agent and IP
      const userAgent = req.get("User-Agent") || "unknown";
      const ip = req.ip || "unknown";
      const crypto = await import("crypto");

      const deviceId = crypto.createHash("md5").update(`${userAgent}-${ip}`).digest("hex");

      req.headers["x-device-id"] = deviceId;
    }
    next();
  }
);

// Export authenticate as an alias for authenticateAccount (for backward compatibility)
export const authenticate = authenticateAccount;
