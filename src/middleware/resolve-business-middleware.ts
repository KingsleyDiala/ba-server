import expressAsyncHandler from "express-async-handler";
import { Request, Response, NextFunction } from "express";
import { getCurrentBusinessService } from "@/services/db/standalone/businessService.js";
import { InternalServerError } from "@/middleware/appError.js";

// In-memory cache for the single-tenant business ID
let cachedBusinessId: string | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 60_000; // 60 seconds

/**
 * Middleware that resolves the current business for single-tenant standalone routes.
 * Must be used AFTER authenticateAccount.
 * Sets req.businessId for use in downstream controllers.
 * Caches the business ID in memory for 60s to avoid a DB query on every request.
 */
export const resolveBusinessId = expressAsyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    if (cachedBusinessId && now < cacheExpiry) {
      req.businessId = cachedBusinessId;
      return next();
    }

    const business = await getCurrentBusinessService();
    cachedBusinessId = business.id;
    cacheExpiry = now + CACHE_TTL_MS;
    req.businessId = business.id;
    next();
  }
);

/**
 * Invalidate the cached business ID (call after business creation/deletion).
 */
export function invalidateBusinessIdCache(): void {
  cachedBusinessId = null;
  cacheExpiry = 0;
}

/**
 * Safely extract businessId from the request.
 * Throws InternalServerError if middleware was not applied.
 */
export function getBusinessId(req: Request): string {
  if (!req.businessId) {
    throw new InternalServerError("businessId not resolved - resolveBusinessId middleware missing");
  }
  return req.businessId;
}
