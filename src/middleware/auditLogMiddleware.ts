import expressAsyncHandler from "express-async-handler";

import { Response } from "express";
import prisma from "../../src/prismaClient.js";
import { GetUserAuthInfoRequest } from "./authMiddleware.js";
import { Prisma } from "@prisma/client";

const auditLogMiddleware = (model: Prisma.ModelName) =>
  expressAsyncHandler(
    async (req: GetUserAuthInfoRequest, res: Response, next) => {
      const userId = req.user?.id;
      if (!userId) {
        throw new Error("Unauthorized: No user found");
      }

      const data = req.body;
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
        const tableName = model.charAt(0).toLowerCase() + model.slice(1);

        const original = await prisma[tableName].findUnique({
          where: { id },
        });

        res.on("finish", async () => {
          if (res.statusCode === 200) {
            await prisma.auditLog.create({
              data: {
                user_id: userId,
                action: "UPDATE",
                model,
                record_id: id,
                details: compareChanges(original, data),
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
                  user_id: userId,
                  action: "CREATE",
                  model,
                  record_id: recordId,
                  details: { newData: data },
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
                user_id: userId,
                action: "DELETE",
                model,
                record_id: id,
                details: {},
              })),
            });
          }
        });
      }

      next();
    }
  );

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
