import { RequestHandler, Request } from "express";
import asyncHandler from "express-async-handler";
import {
  getEntityAuditLogsService,
  getMyAuditLogsService,
} from "../services/db/auth/session-service.js";
import { BadRequestError } from "../middleware/appError.js";
import prisma from "../prismaClient.js";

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

// @desc        Get complete lesson history (lesson + attendance changes)
// @route       GET /api/v1/audit/lesson/:lesson_id/history
// @access      Private
export const getLessonHistoryController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const { lesson_id } = req.params;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;

      if (!lesson_id) {
        throw new BadRequestError("Lesson ID is required");
      }

      // Validate limit
      if (isNaN(limit) || limit < 1 || limit > 1000) {
        throw new BadRequestError("Limit must be a number between 1 and 1000");
      }

      // Get attendance IDs for this lesson
      const attendances = await prisma.lessonAttendance.findMany({
        where: { lesson_id, deleted_at: null },
        select: { id: true, student: { select: { first_name: true, last_name: true } } },
      });

      const attendanceIds = attendances.map(a => a.id);
      const attendanceStudentMap = new Map(
        attendances.map(a => [a.id, `${a.student.first_name} ${a.student.last_name}`])
      );

      // Query audit logs for both lesson and its attendances
      const auditLogs = await prisma.auditLog.findMany({
        where: {
          OR: [
            { entity: "Lesson", entity_id: lesson_id },
            { entity: "LessonAttendance", entity_id: { in: attendanceIds } },
          ],
        },
        orderBy: { created_at: "desc" },
        take: limit,
        include: {
          account: {
            select: {
              id: true,
              email: true,
              entity_type: true,
              entity_id: true,
              User: {
                select: {
                  first_name: true,
                  last_name: true,
                  middle_name: true,
                },
              },
            },
          },
        },
      });

      // Enrich attendance logs with student name for better UX
      const enrichedLogs = auditLogs.map(log => {
        if (log.entity === "LessonAttendance" && log.entity_id) {
          const studentName = attendanceStudentMap.get(log.entity_id);
          return {
            ...log,
            student_name: studentName || null,
          };
        }
        return log;
      });

      res.status(200).json({
        success: true,
        message: "Lesson history retrieved successfully",
        data: {
          lesson_id,
          total: enrichedLogs.length,
          logs: enrichedLogs,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get own activity logs (self-service, no admin permission required)
// @route       GET /api/v1/audit/my-logs
// @access      Private (authenticated only)
export const getMyAuditLogsController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const accountId = (req as any).account?.id;

      if (!accountId) {
        throw new BadRequestError("Authentication required");
      }

      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      const offset = req.query.offset ? parseInt(req.query.offset as string) : 0;
      const action = req.query.action as string | undefined;
      const entity = req.query.entity as string | undefined;
      const search = req.query.search as string | undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      const result = await getMyAuditLogsService(accountId, {
        limit,
        offset,
        action,
        entity,
        search,
        startDate,
        endDate,
      });

      res.status(200).json({
        success: true,
        message: "Activity logs retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);
