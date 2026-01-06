/// <reference path="../types/express/index.d.ts" />
import expressAsyncHandler from "express-async-handler";
import { Request, Response, NextFunction } from "express";
import { verifyAccessToken, extractTokensFromRequest } from "../services/db/auth/token-service.js";
import { hasAccountRoles, hasAccountPermissions } from "../services/db/auth/role-service.js";
import { UnauthorizedError, ForbiddenError } from "./appError.js";
import {
  getLanguageFromReq,
  createResponseMessages,
} from "../utils/response-translation-helper.js";

// Account-based authentication middleware
export const authenticateAccount = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Extract access token from cookies or Authorization header (Bearer token)
    const { accessToken } = extractTokensFromRequest(req);
    const token = accessToken;

    if (!token) {
      throw new UnauthorizedError(rm.error.auth.authenticationRequired());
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
      throw new UnauthorizedError(rm.error.auth.invalidToken());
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

  return expressAsyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const account = req.account;

    if (!account) {
      throw new UnauthorizedError("Account not found in request");
    }

    const hasRoles = await hasAccountRoles(account.id, roles);

    if (!hasRoles) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }

    next();
  });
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

  return expressAsyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const account = req.account;

    if (!account) {
      throw new UnauthorizedError("Account not found in request");
    }

    const hasPermissions = await hasAccountPermissions(account.id, permissions);

    if (!hasPermissions) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }

    next();
  });
};

// Alias for requirePermissions (for backward compatibility)
export const authorizeAccountPermissions = requirePermissions;

// Check if user is an admin
export const requireAdmin = requireRoles(["ADMIN"]);

// Check if user is a super admin
export const requireSuperAdmin = requireRoles(["SUPER_ADMIN"]);

// Check if user can manage fahrschule
export const requireFahrschuleAccess = requirePermissions(["MANAGE_FAHRSCHULE", "READ_FAHRSCHULE"]);

// Helper middleware to add device ID to request if not present
export const ensureDeviceId = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    // Check for device ID in cookies first, then headers
    let deviceId = req.cookies?.deviceId || (req.headers["x-device-id"] as string);

    if (!deviceId) {
      // Generate device ID consistently (same as in session-service.ts)
      const ip_address = req.ip || "unknown";
      const user_agent = req.get("User-Agent") || "unknown";
      const crypto = await import("crypto");
      deviceId = crypto.createHash("md5").update(`${user_agent}-${ip_address}`).digest("hex");
    }

    // Set in headers for backward compatibility
    req.headers["x-device-id"] = deviceId;
    next();
  }
);

// Export authenticate as an alias for authenticateAccount (for backward compatibility)
export const authenticate = authenticateAccount;

/**
 * Allow access if user is accessing their own resource OR has the required permission.
 * Useful for "self or admin" access patterns.
 *
 * @param resourceIdParam - The route parameter name containing the resource owner's ID (e.g., "accountId")
 * @param permission - The permission required to access others' resources
 *
 * @example
 * // Allow user to view own roles, or anyone with MANAGE_ROLES to view any user's roles
 * router.get("/account/:accountId?", authenticateAccount, requireSelfOrPermission("accountId", "MANAGE_ROLES"), handler);
 */
export const requireSelfOrPermission = (resourceIdParam: string, permission: string) => {
  return expressAsyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const account = req.account;

    if (!account) {
      throw new UnauthorizedError("Account not found in request");
    }

    const resourceId = req.params[resourceIdParam];

    // If no resource ID specified or it matches the authenticated user, allow access
    if (!resourceId || resourceId === account.id) {
      return next();
    }

    // Resource ID is different from authenticated user - check permission
    const hasPermission = await hasAccountPermissions(account.id, [permission]);

    if (!hasPermission) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }

    next();
  });
};

/**
 * Authenticate partial token for 2FA verification
 * Partial tokens are issued after password verification when 2FA is enabled
 * They have limited scope and short expiry (5 minutes)
 */
export const authenticatePartialToken = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Extract token from Authorization header only (no cookies for partial tokens)
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }

    if (!token) {
      throw new UnauthorizedError(rm.error.auth.authenticationRequired());
    }

    try {
      // Verify the partial token
      const { payload, account } = await verifyAccessToken(token);

      // Check if this is a partial token (has 2fa_pending flag)
      if (!payload.two_factor_pending) {
        throw new UnauthorizedError("Invalid token type. Expected partial 2FA token.");
      }

      // Set account info for controllers
      req.user = {
        id: payload.account_id,
        email: payload.email,
        entity_type: payload.entity_type,
        entity_id: payload.entity_id,
      };
      req.account = account;
      req.token = token;

      next();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError(rm.error.auth.invalidToken());
    }
  }
);
