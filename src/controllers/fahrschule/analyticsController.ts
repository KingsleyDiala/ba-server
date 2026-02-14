import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import * as analyticsService from "@/services/db/fahrschule/analytics-service.js";

/**
 * Analytics Query Parameters
 */
interface AnalyticsQueryParams {
  start_date: string;
  end_date: string;
  branch_id?: string;
  granularity?: "daily" | "weekly" | "monthly";
}

/**
 * Parse and validate analytics query parameters
 */
function parseAnalyticsParams(query: AnalyticsQueryParams) {
  return {
    startDate: new Date(query.start_date),
    endDate: new Date(query.end_date),
    branchId: query.branch_id,
    granularity: query.granularity || "daily",
  };
}

// @desc        Get booking conversion analytics
// @route       GET /api/v1/fahrschule/analytics/bookings
// @access      Private (requires READ_ANALYTICS permission)
const getBookingConversionAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getBookingConversionAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get cancellation analytics
// @route       GET /api/v1/fahrschule/analytics/cancellations
// @access      Private (requires READ_ANALYTICS permission)
const getCancellationAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getCancellationAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get student retention analytics
// @route       GET /api/v1/fahrschule/analytics/retention
// @access      Private (requires READ_ANALYTICS permission)
const getStudentRetentionAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getStudentRetentionAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get instructor utilization analytics
// @route       GET /api/v1/fahrschule/analytics/utilization
// @access      Private (requires READ_ANALYTICS permission)
const getInstructorUtilizationAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getInstructorUtilizationAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get test center performance analytics
// @route       GET /api/v1/fahrschule/analytics/test-centers
// @access      Private (requires READ_ANALYTICS permission)
const getTestCenterAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getTestCenterAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get document compliance analytics
// @route       GET /api/v1/fahrschule/analytics/compliance
// @access      Private (requires READ_ANALYTICS permission)
const getDocumentComplianceAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getDocumentComplianceAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get dashboard overview KPIs
// @route       GET /api/v1/fahrschule/analytics/overview
// @access      Private (requires READ_ANALYTICS permission)
const getOverview: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getOverviewAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get student analytics
// @route       GET /api/v1/fahrschule/analytics/students
// @access      Private (requires READ_ANALYTICS permission)
const getStudentAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getStudentAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get lesson analytics
// @route       GET /api/v1/fahrschule/analytics/lessons
// @access      Private (requires READ_ANALYTICS permission)
const getLessonAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getLessonAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get all instructors analytics
// @route       GET /api/v1/fahrschule/analytics/instructors
// @access      Private (requires READ_ANALYTICS permission)
const getInstructorAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getInstructorAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get single instructor analytics (own data)
// @route       GET /api/v1/fahrschule/analytics/instructors/:instructorId
// @access      Private (requires READ_ANALYTICS or READ_OWN_ANALYTICS for self)
const getInstructorOwnAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId } = req.params;
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getInstructorOwnAnalytics(instructorId, params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get exam analytics
// @route       GET /api/v1/fahrschule/analytics/exams
// @access      Private (requires READ_ANALYTICS permission)
const getExamAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getExamAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get financial analytics
// @route       GET /api/v1/fahrschule/analytics/financial
// @access      Private (requires READ_FINANCIAL_ANALYTICS permission)
const getFinancialAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getFinancialAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get vehicle analytics
// @route       GET /api/v1/fahrschule/analytics/vehicles
// @access      Private (requires READ_ANALYTICS permission)
const getVehicleAnalytics: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const params = parseAnalyticsParams(req.query as unknown as AnalyticsQueryParams);

    const data = await analyticsService.getVehicleAnalytics(params);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

export {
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
};
