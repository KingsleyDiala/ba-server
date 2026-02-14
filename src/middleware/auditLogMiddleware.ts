import expressAsyncHandler from "express-async-handler";
import { Response, Request } from "express";
import prisma from "@/prismaClient.js";
import { Prisma } from "@prisma/client";
import { logger } from "@/utils/logger.js";
import { extractIpAddress, extractUserAgent } from "@/utils/device-id.js";

/**
 * Track in-flight audit log writes so test cleanup can wait for them.
 * Prevents TRUNCATE lock contention with async res.on("finish") callbacks.
 */
const _pendingWrites: Set<Promise<unknown>> = new Set();

function _trackAuditWrite(promise: Promise<unknown>): void {
  _pendingWrites.add(promise);
  promise
    .catch(err => {
      if (process.env.NODE_ENV !== "test") {
        logger.error("Audit log write failed", { error: err });
      }
    })
    .finally(() => _pendingWrites.delete(promise));
}

/**
 * Wait for all in-flight audit log writes to complete.
 * Called by test cleanup before TRUNCATE to prevent lock contention.
 */
export async function flushPendingAuditWrites(): Promise<void> {
  if (_pendingWrites.size > 0) {
    await Promise.allSettled([..._pendingWrites]);
  }
}

// Audit middleware options interface
interface AuditOptions {
  entity: Prisma.ModelName;
  action?: string; // Explicit action override
  captureResponse?: boolean; // Whether to capture response data
  captureRequest?: boolean; // Whether to capture request data
}

// Utility to strip file/buffer/function fields from an object (shallow)
function stripFiles(obj: any) {
  if (!obj || typeof obj !== "object") {
    return obj;
  }
  const result: any = {};
  for (const key in obj) {
    const value = obj[key];
    // If value is an image file (express-fileupload)
    if (value && value.mimetype && value.mimetype.startsWith("image/")) {
      // Only keep serializable metadata
      result[key] = {
        name: value.name,
        size: value.size,
        mimetype: value.mimetype,
        md5: value.md5,
      };
      continue;
    }
    if (
      value &&
      (typeof value === "function" ||
        Buffer.isBuffer(value) ||
        (typeof value === "object" &&
          (value instanceof File || value instanceof Blob || Buffer.isBuffer(value))))
    ) {
      // skip file-like or function fields
      continue;
    }
    result[key] = value;
  }
  return result;
}

// Utility to ensure entity_id is always a string
function normalizeEntityId(id: unknown): string {
  if (Array.isArray(id)) {
    // For arrays, join with comma for audit trail readability
    return id.join(",");
  }
  if (id === null || id === undefined) {
    return "";
  }
  return String(id);
}

// Check if request is a bulk delete operation (POST used for DELETE)
function isBulkDeleteRequest(req: Request): boolean {
  return req.method === "POST" && Boolean(req.url?.includes("/delete"));
}

// Main audit middleware factory - supports both old and new usage
const auditLogMiddleware = (entityOrOptions: Prisma.ModelName | AuditOptions, action?: string) => {
  // Handle backward compatibility and new options
  const options: AuditOptions =
    typeof entityOrOptions === "string"
      ? { entity: entityOrOptions, action, captureResponse: true, captureRequest: true }
      : { captureResponse: true, captureRequest: true, ...entityOrOptions };

  const { entity, action: explicitAction, captureResponse, captureRequest } = options;

  return expressAsyncHandler(async (req: Request, res: Response, next) => {
    // Get user ID from various possible sources
    const userId = req.user?.id || (req.user as any)?.entity_id || req.account?.id;
    if (!userId) {
      // Log warning but don't throw error - let the route handle authentication
      // Suppress warning in test environment to reduce noise
      if (process.env.NODE_ENV !== "test") {
        logger.warn("Audit middleware: No user ID found in request");
      }
      return next();
    }

    // Extract client info for audit trail
    const ip_address = extractIpAddress(req);
    const user_agent = extractUserAgent(req);

    // Use safeData for logging
    const data = captureRequest ? req.body : {};
    const safeData = stripFiles(data || {});

    // Determine the action
    const getAction = (method: string, explicitAction?: string, isBulkDelete?: boolean): string => {
      if (explicitAction) {
        return explicitAction.toUpperCase();
      }

      // Handle POST requests that are actually delete operations
      if (isBulkDelete) {
        return "DELETE";
      }

      switch (method) {
        case "POST":
          return "CREATE";
        case "PUT":
        case "PATCH":
          return "UPDATE";
        case "DELETE":
          return "DELETE";
        default:
          return method.toUpperCase();
      }
    };

    // Check if this is a bulk delete operation (POST /delete)
    const isBulkDelete = isBulkDeleteRequest(req);

    if (req.method === "PUT" || req.method === "PATCH") {
      const id = req.params.id;
      if (!id) {
        return next();
      }

      const tableName = entity.charAt(0).toLowerCase() + entity.slice(1);

      const original = await (prisma as any)[tableName].findUnique({
        where: { id },
      });

      res.on("finish", () => {
        if (res.statusCode === 200) {
          _trackAuditWrite(
            prisma.auditLog.create({
              data: {
                account_id: userId,
                action: getAction(req.method, explicitAction),
                entity: entity,
                entity_id: id,
                ip_address,
                user_agent,
                new_values: compareChanges(original, safeData),
              },
            })
          );
        }
      });
    } else if (isBulkDelete) {
      // Handle POST requests that are actually bulk delete operations (POST /delete)
      // Extract IDs from body - support both 'ids' and 'id' properties
      const bodyIds = req.body.ids || req.body.id;
      const idsToLog: string[] = Array.isArray(bodyIds) ? bodyIds : bodyIds ? [bodyIds] : [];

      if (idsToLog.length === 0) {
        return next();
      }

      res.on("finish", () => {
        if (res.statusCode === 200) {
          _trackAuditWrite(
            prisma.auditLog.createMany({
              data: idsToLog.map((id: string) => ({
                account_id: userId,
                action: getAction(req.method, explicitAction, true),
                entity: entity,
                entity_id: normalizeEntityId(id),
                ip_address,
                user_agent,
                new_values: { timestamp: new Date().toISOString() },
              })),
            })
          );
        }
      });
    } else if (req.method === "POST") {
      // Always override res.json to capture response data and IDs for backward compatibility
      const originalJson = res.json;
      res.json = function (body: any) {
        // Store response body if captureResponse is enabled
        if (captureResponse) {
          res.locals.responseBody = body;
        }

        // Extract and store created IDs for backward compatibility with tests
        if (body && typeof body === "object") {
          if (body.id) {
            // Single ID from response
            res.locals.createdId = body.id;
          } else if (body.ids && Array.isArray(body.ids)) {
            // Multiple IDs from response
            res.locals.createdId = body.ids;
          } else if (body.data && body.data.id) {
            // ID nested in data object
            res.locals.createdId = body.data.id;
          }
        }

        return originalJson.call(this, body);
      };

      res.on("finish", () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          // Try multiple ways to get the record ID
          let recordId = res.locals.createdId || data.id;

          // If not found, try to extract from response body
          if (!recordId && res.locals.responseBody) {
            const responseData = res.locals.responseBody.data;
            recordId = responseData?.id;
          }

          if (recordId) {
            _trackAuditWrite(
              prisma.auditLog.create({
                data: {
                  account_id: userId,
                  action: getAction(req.method, explicitAction),
                  entity: entity,
                  entity_id: normalizeEntityId(recordId),
                  ip_address,
                  user_agent,
                  new_values: captureRequest
                    ? { newData: safeData }
                    : { timestamp: new Date().toISOString() },
                },
              })
            );
          }
        }
      });
    } else if (req.method === "DELETE") {
      // Handle both URL params and body IDs (support both 'ids' and 'id' properties)
      const bodyIds = req.body.ids || req.body.id;
      const paramId = req.params.id; // Single ID from URL params

      // Build array of IDs to log
      let idsToLog: string[] = [];
      if (Array.isArray(bodyIds) && bodyIds.length > 0) {
        idsToLog = bodyIds;
      } else if (bodyIds) {
        idsToLog = [bodyIds];
      } else if (paramId) {
        idsToLog = [paramId];
      }

      if (idsToLog.length === 0) {
        return next();
      } // Skip if no IDs found

      res.on("finish", () => {
        if (res.statusCode === 200) {
          _trackAuditWrite(
            prisma.auditLog.createMany({
              data: idsToLog.map((id: string) => ({
                account_id: userId,
                action: getAction(req.method, explicitAction),
                entity: entity,
                entity_id: normalizeEntityId(id),
                ip_address,
                user_agent,
                new_values: { timestamp: new Date().toISOString() },
              })),
            })
          );
        }
      });
    } else if (
      req.method === "GET" &&
      (req.url.includes("/download") || req.url.includes("/export"))
    ) {
      // Audit sensitive GET operations like downloads and exports
      const paramId = req.params.id || req.params.studentId;

      if (!paramId) {
        return next();
      }

      res.on("finish", () => {
        if (res.statusCode === 200) {
          const action = explicitAction || (req.url.includes("/download") ? "DOWNLOAD" : "EXPORT");
          _trackAuditWrite(
            prisma.auditLog.create({
              data: {
                account_id: userId,
                action: action,
                entity: entity,
                entity_id: normalizeEntityId(paramId),
                ip_address,
                user_agent,
                new_values: {
                  url: req.url,
                  timestamp: new Date().toISOString(),
                },
              },
            })
          );
        }
      });
    }

    next();
  });
};

// Compare old and new data
const compareChanges = (original: any, updated: any) => {
  const changes: Record<string, { old: any; new: any }> = {};
  for (const key in updated) {
    if (original?.[key] !== updated[key]) {
      changes[key] = { old: original?.[key], new: updated[key] };
    }
  }
  return changes;
};

// Convenience function for explicit actions
export const auditAction = (
  entity: Prisma.ModelName,
  action: string,
  options?: Partial<AuditOptions>
) => {
  return auditLogMiddleware({
    entity,
    action,
    captureResponse: true,
    captureRequest: true,
    ...options,
  });
};

export default auditLogMiddleware;
