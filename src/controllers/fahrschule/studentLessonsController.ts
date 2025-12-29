import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getStudentLessons,
  getStudentLessonById,
  requestCancellation,
  getInstructorCancellationRequests,
  approveCancellationRequest,
  rejectCancellationRequest,
} from "@/services/db/fahrschule/studentLessons.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

/**
 * Get student lessons (training appointments)
 * @route GET /api/v1/fahrschule/students/:studentId/lessons
 * @access Private (Student or Admin)
 */
const getStudentLessonsHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId } = req.params;
    const { status, lesson_type, class_id, page, limit } = req.query;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!studentId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("student_id_required"),
      });
      return;
    }

    const result = await getStudentLessons(
      studentId,
      {
        status: status as "upcoming" | "past" | "all",
        lesson_type: lesson_type as string,
        class_id: class_id as string,
      },
      {
        page: page ? parseInt(page as string) : 1,
        limit: limit ? parseInt(limit as string) : 20,
      }
    );

    res.status(200).json({
      success: true,
      data: result.data,
      meta: {
        total: result.total,
        upcoming_count: result.upcoming_count,
        past_count: result.past_count,
        page: page ? parseInt(page as string) : 1,
        limit: limit ? parseInt(limit as string) : 20,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get a single student lesson by ID
 * @route GET /api/v1/fahrschule/students/:studentId/lessons/:lessonId
 * @access Private (Student or Admin)
 */
const getStudentLessonHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, lessonId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!studentId || !lessonId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("missing_required_params"),
      });
      return;
    }

    const lesson = await getStudentLessonById(lessonId, studentId);

    if (!lesson) {
      res.status(404).json({
        success: false,
        message: rm.error.general("lesson_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: lesson,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Request cancellation for a lesson
 * @route POST /api/v1/fahrschule/students/:studentId/lessons/:lessonId/cancel
 * @access Private (Student only)
 */
const requestCancellationHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { studentId, lessonId } = req.params;
    const { reason } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!studentId || !lessonId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("missing_required_params"),
      });
      return;
    }

    if (!reason || reason.trim().length === 0) {
      res.status(400).json({
        success: false,
        message: rm.error.general("cancellation_reason_required"),
      });
      return;
    }

    const result = await requestCancellation({
      appointment_id: lessonId,
      student_id: studentId,
      reason: reason.trim(),
    });

    res.status(200).json({
      success: true,
      data: result,
      message: result.message,
    });
  } catch (error: any) {
    if (error.message?.includes("not found") || error.message?.includes("access")) {
      res.status(404).json({
        success: false,
        message: error.message,
      });
      return;
    }
    if (
      error.message?.includes("past") ||
      error.message?.includes("cancelled") ||
      error.message?.includes("pending")
    ) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }
    next(error);
  }
});

/**
 * Get pending cancellation requests for instructor
 * @route GET /api/v1/fahrschule/instructors/:instructorId/cancellation-requests
 * @access Private (Instructor only)
 */
const getInstructorCancellationRequestsHandler: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { instructorId } = req.params;
      const { page, limit } = req.query;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      if (!instructorId) {
        res.status(400).json({
          success: false,
          message: rm.error.general("instructor_id_required"),
        });
        return;
      }

      const result = await getInstructorCancellationRequests(instructorId, {
        page: page ? parseInt(page as string) : 1,
        limit: limit ? parseInt(limit as string) : 20,
      });

      res.status(200).json({
        success: true,
        data: result.data,
        meta: {
          total: result.total,
          page: page ? parseInt(page as string) : 1,
          limit: limit ? parseInt(limit as string) : 20,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Approve a cancellation request
 * @route PATCH /api/v1/fahrschule/instructors/:instructorId/cancellation-requests/:requestId/approve
 * @access Private (Instructor only)
 */
const approveCancellationRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId, requestId } = req.params;
    const { response } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId || !requestId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("missing_required_params"),
      });
      return;
    }

    const success = await approveCancellationRequest(requestId, instructorId, response);

    if (!success) {
      res.status(404).json({
        success: false,
        message: rm.error.general("cancellation_request_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Reject a cancellation request
 * @route PATCH /api/v1/fahrschule/instructors/:instructorId/cancellation-requests/:requestId/reject
 * @access Private (Instructor only)
 */
const rejectCancellationRequestHandler: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { instructorId, requestId } = req.params;
    const { response } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!instructorId || !requestId) {
      res.status(400).json({
        success: false,
        message: rm.error.general("missing_required_params"),
      });
      return;
    }

    const success = await rejectCancellationRequest(requestId, instructorId, response);

    if (!success) {
      res.status(404).json({
        success: false,
        message: rm.error.general("cancellation_request_not_found"),
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: rm.general.dataSaved(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  getStudentLessonsHandler,
  getStudentLessonHandler,
  requestCancellationHandler,
  getInstructorCancellationRequestsHandler,
  approveCancellationRequestHandler,
  rejectCancellationRequestHandler,
};
