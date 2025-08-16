import expressAsyncHandler from "express-async-handler";

import { Response } from "express";
import prisma from "@/prismaClient.js";
import { AccountAuthRequest } from "./account-auth-middleware.js";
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
  expressAsyncHandler(async (req: AccountAuthRequest, res: Response, next) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new Error("Unauthorized: No user found");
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
      const { ids } = req.body; // Array of IDs
      if (!Array.isArray(ids) || !ids.length) return next(); // Skip if invalid

      res.on("finish", async () => {
        if (res.statusCode === 200) {
          await prisma.auditLog.createMany({
            data: ids.map((id: string) => ({
              account_id: userId,
              action: "DELETE",
              entity: entity,
              entity_id: id,
              new_values: {},
            })),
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
