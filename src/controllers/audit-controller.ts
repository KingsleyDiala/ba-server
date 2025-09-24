import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getEntityAuditLogsService } from "../services/db/auth/session-service.js";
import { BadRequestError } from "../middleware/appError.js";
import { Request } from "express";

// @desc        Get audit logs for a specific entity
// @route       GET /api/v1/audit/entity/:entity/:entity_id
// @access      Private
export const getEntityAuditLogsController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const { entity, entity_id } = req.params;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;

      if (!entity || !entity_id) {
        throw new BadRequestError("Entity and entity_id are required");
      }

      // Validate limit
      if (isNaN(limit) || limit < 1 || limit > 1000) {
        throw new BadRequestError("Limit must be a number between 1 and 1000");
      }

      const auditLogs = await getEntityAuditLogsService(entity, entity_id, limit);

      res.status(200).json({
        success: true,
        message: "Audit logs retrieved successfully",
        data: auditLogs,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get audit logs for account (existing functionality)
// @route       GET /api/v1/audit/account/:account_id
// @access      Private
export const getAccountAuditLogsController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const { account_id } = req.params;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;

      if (!account_id) {
        throw new BadRequestError("Account ID is required");
      }

      // Validate limit
      if (isNaN(limit) || limit < 1 || limit > 1000) {
        throw new BadRequestError("Limit must be a number between 1 and 1000");
      }

      const { getAuditLogsService } = await import("../services/db/auth/session-service.js");
      const auditLogs = await getAuditLogsService(account_id, limit);

      res.status(200).json({
        success: true,
        message: "Account audit logs retrieved successfully",
        data: {
          account_id,
          total: auditLogs.length,
          logs: auditLogs,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
