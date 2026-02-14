import express from "express";
import {
  getOverview,
  getStudentAnalytics,
  getLessonAnalytics,
  getInstructorAnalytics,
  getInstructorOwnAnalytics,
  getExamAnalytics,
  getFinancialAnalytics,
  getVehicleAnalytics,
  getBookingConversionAnalytics,
  getCancellationAnalytics,
  getStudentRetentionAnalytics,
  getInstructorUtilizationAnalytics,
  getTestCenterAnalytics,
  getDocumentComplianceAnalytics,
} from "@/controllers/fahrschule/analyticsController.js";
import { authenticateAccount, requirePermissions } from "@/middleware/account-auth-middleware.js";
import {
  validateAnalyticsQuery,
  validateInstructorIdParam,
} from "@/middleware/validators/analytics-validators.js";
import { PERMISSIONS } from "@/constants/rbac.js";

const analyticsRoutes = express.Router();

/**
 * Analytics Routes
 *
 * All routes require authentication and appropriate permissions.
 * Query parameters:
 * - start_date (required): ISO date string
 * - end_date (required): ISO date string
 * - branch_id (optional): Filter by branch
 * - granularity (optional): 'daily' | 'weekly' | 'monthly'
 */

// Dashboard Overview - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/overview",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getOverview
);

// Student Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/students",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getStudentAnalytics
);

// Lesson Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/lessons",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getLessonAnalytics
);

// All Instructors Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/instructors",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getInstructorAnalytics
);

// Single Instructor Analytics (self or with READ_ANALYTICS permission)
// Instructors with READ_OWN_ANALYTICS can view their own data
analyticsRoutes.get(
  "/instructors/:instructorId",
  authenticateAccount,
  validateInstructorIdParam,
  validateAnalyticsQuery,
  getInstructorOwnAnalytics
);

// Exam Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/exams",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getExamAnalytics
);

// Financial Analytics - requires READ_FINANCIAL_ANALYTICS permission
analyticsRoutes.get(
  "/financial",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_FINANCIAL_ANALYTICS),
  validateAnalyticsQuery,
  getFinancialAnalytics
);

// Vehicle Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/vehicles",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getVehicleAnalytics
);

// Booking Conversion Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/bookings",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getBookingConversionAnalytics
);

// Cancellation Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/cancellations",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getCancellationAnalytics
);

// Student Retention Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/retention",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getStudentRetentionAnalytics
);

// Instructor Utilization Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/utilization",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getInstructorUtilizationAnalytics
);

// Test Center Performance Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/test-centers",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getTestCenterAnalytics
);

// Document Compliance Analytics - requires READ_ANALYTICS permission
analyticsRoutes.get(
  "/compliance",
  authenticateAccount,
  requirePermissions(PERMISSIONS.READ_ANALYTICS),
  validateAnalyticsQuery,
  getDocumentComplianceAnalytics
);

export default analyticsRoutes;
