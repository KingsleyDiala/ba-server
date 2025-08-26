import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getSessionCleanupJobStatus,
  triggerSessionCleanupManually,
} from "../jobs/session-cleanup.js";
import {
  getCourseStatusUpdateJobStatus,
  triggerCourseStatusUpdate,
} from "../jobs/course-status-update.js";
import { getLoginLogCleanupJobStatus, triggerLoginLogCleanup } from "../jobs/login-log-cleanup.js";
import { getJobsEnvironmentInfo } from "../jobs/index.js";
import { getSessionStatsService } from "../services/db/auth/session-service.js";
import {
  getLanguageFromReq,
  createResponseMessages,
} from "../utils/response-translation-helper.js";

// Extend Request interface to include authenticated account
interface AuthenticatedRequest extends Request {
  account: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
    is_active: boolean;
    email_verified: boolean;
  };
}

// Get cron job status
const getCronJobsStatus = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const sessionCleanupStatus = getSessionCleanupJobStatus();
  const courseStatusUpdateStatus = getCourseStatusUpdateJobStatus();
  const loginLogCleanupStatus = getLoginLogCleanupJobStatus();
  const environmentInfo = getJobsEnvironmentInfo();

  res.status(200).json({
    success: true,
    message: rm.admin.cronJobsStatusRetrieved(),
    data: {
      environment: environmentInfo,
      sessionCleanup: sessionCleanupStatus,
      courseStatusUpdate: courseStatusUpdateStatus,
      loginLogCleanup: loginLogCleanupStatus,
    },
  });
});

// Get session statistics
const getSessionStats = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { account_id } = req.query;

  const stats = await getSessionStatsService(account_id ? String(account_id) : undefined);

  res.status(200).json({
    success: true,
    message: rm.admin.sessionStatisticsRetrieved(),
    data: stats,
  });
});

// Manually trigger session cleanup
const triggerSessionCleanup = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const result = await triggerSessionCleanupManually();

    if (result.success) {
      res.status(200).json({
        success: true,
        message: rm.admin.sessionCleanupCompleted(),
        data: {
          deletedCount: result.deletedCount,
        },
      });
    } else {
      res.status(500).json({
        success: false,
        message: rm.admin.sessionCleanupFailed(),
        error: result.error,
      });
    }
  }
);

// Test session cleanup (dry run - just get what would be deleted)
const testSessionCleanup = expressAsyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { days = 90 } = req.query;
  const cleanupDays = Number(days);

  if (isNaN(cleanupDays) || cleanupDays < 1) {
    res.status(400).json({
      success: false,
      message: rm.error.admin.invalidDaysParameter(),
    });
    return;
  }

  // Calculate what would be deleted (dry run)
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - cleanupDays);

  // Import prisma here to avoid circular dependencies
  const { default: prisma } = await import("../prismaClient.js");

  const sessionsToDelete = await prisma.session.count({
    where: {
      OR: [
        {
          is_revoked: true,
          updated_at: { lt: cutoffDate },
        },
        { expires_at: { lt: cutoffDate } },
      ],
    },
  });

  const refreshTokensToDelete = await prisma.refreshToken.count({
    where: {
      session: {
        OR: [{ is_revoked: true }, { expires_at: { lt: cutoffDate } }],
      },
    },
  });

  res.status(200).json({
    success: true,
    message: rm.admin.cleanupTestCompleted(),
    data: {
      dryRun: true,
      cleanupDays,
      cutoffDate,
      sessionsToDelete,
      refreshTokensToDelete,
      warning: "This is a dry run. No data was actually deleted.",
    },
  });
});

// Get detailed session information for admin dashboard
const getDetailedSessionInfo = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { account_id, limit = 10, offset = 0 } = req.query;

    // Import prisma here to avoid circular dependencies
    const { default: prisma } = await import("../prismaClient.js");

    const whereClause = account_id ? { account_id: String(account_id) } : {};
    const now = new Date();

    // Get recent sessions
    const recentSessions = await prisma.session.findMany({
      where: whereClause,
      include: {
        account: {
          select: {
            email: true,
            entity_type: true,
            entity_id: true,
          },
        },
        refreshTokens: {
          select: {
            id: true,
            is_revoked: true,
            expires_at: true,
          },
        },
      },
      orderBy: { created_at: "desc" },
      take: Number(limit),
      skip: Number(offset),
    });

    // Get session distribution by status
    const sessionDistribution = await Promise.all([
      prisma.session.count({
        where: { ...whereClause, is_revoked: false, expires_at: { gt: now } },
      }),
      prisma.session.count({
        where: { ...whereClause, is_revoked: true },
      }),
      prisma.session.count({
        where: { ...whereClause, is_revoked: false, expires_at: { lte: now } },
      }),
    ]);

    res.status(200).json({
      success: true,
      message: rm.admin.detailedSessionInfoRetrieved(),
      data: {
        sessions: recentSessions,
        distribution: {
          active: sessionDistribution[0],
          revoked: sessionDistribution[1],
          expired: sessionDistribution[2],
        },
        pagination: {
          limit: Number(limit),
          offset: Number(offset),
        },
      },
    });
  }
);

// Manually trigger course status update
const triggerCourseStatusUpdateJob = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    try {
      const result = await triggerCourseStatusUpdate();

      if (result.success) {
        res.status(200).json({
          success: true,
          message: rm.admin.courseStatusUpdateTriggered(),
          data: {
            updatedCount: result.updatedCount,
          },
        });
      } else {
        res.status(500).json({
          success: false,
          message: rm.admin.courseStatusUpdateFailed(),
          error: result.error,
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        message: rm.admin.courseStatusUpdateError(),
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

// Manually trigger login log cleanup
const triggerLoginLogCleanupJob = expressAsyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    try {
      const result = await triggerLoginLogCleanup();

      if (result.success) {
        res.status(200).json({
          success: true,
          message: rm.admin.loginLogCleanupTriggered(),
          data: {
            deletedCount: result.deletedCount,
            retentionDays: result.retentionDays,
          },
        });
      } else {
        res.status(500).json({
          success: false,
          message: rm.admin.loginLogCleanupFailed(),
          error: result.error,
        });
      }
    } catch (error) {
      res.status(500).json({
        success: false,
        message: rm.admin.loginLogCleanupError(),
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
);

export {
  getCronJobsStatus,
  getSessionStats,
  triggerSessionCleanup,
  testSessionCleanup,
  getDetailedSessionInfo,
  triggerCourseStatusUpdateJob,
  triggerLoginLogCleanupJob,
};
