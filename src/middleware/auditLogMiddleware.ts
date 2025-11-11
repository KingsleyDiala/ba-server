import expressAsyncHandler from "express-async-handler";
import { Response, Request } from "express";
import prisma from "@/prismaClient.js";
import { Prisma } from "@prisma/client";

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
        console.warn("Audit middleware: No user ID found in request");
      }
      return next();
    }

    // Use safeData for logging
    const data = captureRequest ? req.body : {};
    const safeData = stripFiles(data || {});

    // Determine the action
    const getAction = (method: string, explicitAction?: string): string => {
      if (explicitAction) {
        return explicitAction.toUpperCase();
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

    if (req.method === "PUT" || req.method === "PATCH") {
      const id = req.params.id;
      if (!id) {
        return next();
      }

      const tableName = entity.charAt(0).toLowerCase() + entity.slice(1);

      const original = await (prisma as any)[tableName].findUnique({
        where: { id },
      });

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          await prisma.auditLog.create({
            data: {
              account_id: userId,
              action: getAction(req.method, explicitAction),
              entity: entity,
              entity_id: id,
              new_values: compareChanges(original, safeData),
            },
          });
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

      res.on("finish", async () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          // Try multiple ways to get the record ID
          let recordId = res.locals.createdId || data.id;

          // If not found, try to extract from response body
          if (!recordId && res.locals.responseBody) {
            const responseData = res.locals.responseBody.data;
            recordId = responseData?.id;
          }

          if (recordId) {
            await prisma.auditLog.create({
              data: {
                account_id: userId,
                action: getAction(req.method, explicitAction),
                entity: entity,
                entity_id: recordId,
                new_values: captureRequest
                  ? { newData: safeData }
                  : { timestamp: new Date().toISOString() },
              },
            });
          }
        }
      });
    } else if (req.method === "DELETE") {
      // Handle both URL params and body IDs
      const { ids } = req.body; // Array of IDs from body
      const paramId = req.params.id; // Single ID from URL params

      const idsToLog = ids && Array.isArray(ids) && ids.length > 0 ? ids : paramId ? [paramId] : [];

      if (idsToLog.length === 0) {
        return next();
      } // Skip if no IDs found

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          await prisma.auditLog.createMany({
            data: idsToLog.map((id: string) => ({
              account_id: userId,
              action: getAction(req.method, explicitAction),
              entity: entity,
              entity_id: id,
              new_values: { timestamp: new Date().toISOString() },
            })),
          });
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

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          const action = explicitAction || (req.url.includes("/download") ? "DOWNLOAD" : "EXPORT");
          await prisma.auditLog.create({
            data: {
              account_id: userId,
              action: action,
              entity: entity,
              entity_id: paramId,
              new_values: {
                url: req.url,
                timestamp: new Date().toISOString(),
              },
            },
          });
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
