import expressAsyncHandler from "express-async-handler";

import { Response, Request } from "express";
import prisma from "@/prismaClient.js";
import { Prisma } from "@prisma/client";

// Utility to strip file/buffer/function fields from an object (shallow)
function stripFiles(obj: any) {
  if (!obj || typeof obj !== "object") return obj;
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

const auditLogMiddleware = (entity: Prisma.ModelName) =>
  expressAsyncHandler(async (req: Request, res: Response, next) => {
    // Get user ID from various possible sources
    const userId = req.user?.id || (req.user as any)?.entity_id || req.account?.id;
    if (!userId) {
      // Log warning but don't throw error - let the route handle authentication
      console.warn("Audit middleware: No user ID found in request");
      return next();
    }

    // Use safeData for logging
    const data = req.body;
    const safeData = stripFiles(data);
    const originalJson = res.json;

    // Capture created ID for POST
    res.json = function (body: any) {
      res.locals.createdId = body?.id || body?.ids; // Handle single or multiple IDs
      return originalJson.call(this, body);
    };

    if (req.method === "PUT" || req.method === "PATCH") {
      const { id } = req.params;
      if (!id) return next(); // Skip if no ID (validation will fail later)

      // Convert first letter of string to lower case
      const tableName = entity.charAt(0).toLowerCase() + entity.slice(1);

      const original = await prisma[tableName].findUnique({
        where: { id },
      });

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          await prisma.auditLog.create({
            data: {
              account_id: userId,
              action: "UPDATE",
              entity: entity,
              entity_id: id,
              new_values: compareChanges(original, safeData),
            },
          });
        }
      });
    } else if (req.method === "POST") {
      res.on("finish", async () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          const recordId = res.locals.createdId || data.id;
          if (recordId) {
            await prisma.auditLog.create({
              data: {
                account_id: userId,
                action: "CREATE",
                entity: entity,
                entity_id: recordId,
                new_values: { newData: safeData },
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

      if (idsToLog.length === 0) return next(); // Skip if no IDs found

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          await prisma.auditLog.createMany({
            data: idsToLog.map((id: string) => ({
              account_id: userId,
              action: "DELETE",
              entity: entity,
              entity_id: id,
              new_values: {},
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

      if (!paramId) return next();

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          const action = req.url.includes("/download") ? "DOWNLOAD" : "EXPORT";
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

export default auditLogMiddleware;
