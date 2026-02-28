/**
 * Lesson Rating Controller
 * Handles HTTP requests for lesson ratings
 */

import expressAsyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import {
  getMostRecentUnratedLessonService,
  createLessonRatingService,
  skipLessonRatingService,
  getInstructorRatingSummaryService,
} from "../../services/db/fahrschule/lessonRatingService.js";
import { createTranslationHelpers } from "@/utils/translate.js";
import { BadRequestError, NotFoundError, ForbiddenError } from "@/middleware/appError.js";
import prisma from "@/prismaClient.js";
import { hasAccountPermissions } from "@/services/db/auth/role-service.js";

// =============================================================================
// Types
// =============================================================================

interface CreateRatingBody {
  appointment_id: string;
  rating: number;
  feedback?: string;
}

interface SkipRatingBody {
  appointment_id: string;
}

// =============================================================================
// Controllers
// =============================================================================

/**
 * GET /students/:studentId/lessons/unrated
 * Get the most recent unrated completed lesson for a student
 */
export const getUnratedLessonHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const { studentId } = req.params;
  const account = (req as any).account;
  const { tError } = createTranslationHelpers(req);

  // Verify the requesting account has access to this student's data
  // Allow if the user is the student themselves, or if they have READ_STUDENTS permission
  if (account.entity_id !== studentId) {
    const canReadStudents = await hasAccountPermissions(account.id, ["READ_STUDENTS"]);
    if (!canReadStudents) {
      throw new ForbiddenError(tError("common.forbidden"));
    }
  }

  const lesson = await getMostRecentUnratedLessonService(studentId);

  res.json({
    success: true,
    data: lesson,
  });
});

/**
 * POST /fahrschule/ratings
 * Create a new lesson rating
 */
export const createRatingHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const account = (req as any).account;
  const { tSuccess, tError } = createTranslationHelpers(req);
  const { appointment_id, rating, feedback } = req.body as CreateRatingBody;

  // Validate required fields
  if (!appointment_id) {
    throw new BadRequestError(tError("validation.required_field", { field: "appointment_id" }));
  }

  if (rating === undefined || rating === null) {
    throw new BadRequestError(tError("validation.required_field", { field: "rating" }));
  }

  // Validate rating range
  if (rating < 1 || rating > 5) {
    throw new BadRequestError(tError("rating.invalid_rating"));
  }

  // Require feedback for low ratings (1-2 stars)
  if (rating <= 2 && (!feedback || feedback.trim().length < 20)) {
    throw new BadRequestError(tError("rating.feedback_required"));
  }

  // Get instructor_id from the appointment
  const appointment = await prisma.trainingAppointment.findUnique({
    where: { id: appointment_id },
    select: { instructor_id: true, student_id: true },
  });

  if (!appointment) {
    throw new NotFoundError(tError("rating.appointment_not_found"));
  }

  if (!appointment.instructor_id) {
    throw new BadRequestError(tError("rating.no_instructor"));
  }

  // Verify student owns this appointment
  if (appointment.student_id !== account.entity_id) {
    throw new BadRequestError(tError("rating.not_your_lesson"));
  }

  try {
    const lessonRating = await createLessonRatingService({
      appointment_id,
      student_id: account.entity_id,
      instructor_id: appointment.instructor_id,
      rating,
      feedback: feedback?.trim(),
    });

    res.status(201).json({
      success: true,
      message: tSuccess("rating.created"),
      data: lessonRating,
    });
  } catch (error: any) {
    if (error.message === "Rating already exists for this lesson") {
      throw new BadRequestError(tError("rating.already_rated"));
    }
    throw error;
  }
});

/**
 * POST /fahrschule/ratings/skip
 * Skip rating for a lesson (Later button)
 */
export const skipRatingHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const account = (req as any).account;
  const { tSuccess, tError } = createTranslationHelpers(req);
  const { appointment_id } = req.body as SkipRatingBody;

  if (!appointment_id) {
    throw new BadRequestError(tError("validation.required_field", { field: "appointment_id" }));
  }

  try {
    await skipLessonRatingService(appointment_id, account.entity_id);

    res.json({
      success: true,
      message: tSuccess("rating.skipped"),
    });
  } catch (error: any) {
    if (error.message.includes("does not belong")) {
      throw new BadRequestError(tError("rating.not_your_lesson"));
    }
    throw error;
  }
});

/**
 * GET /fahrschule/ratings/instructors/:instructorId/summary
 * Get aggregated rating summary for an instructor
 */
export const getInstructorRatingSummaryHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const { instructorId } = req.params;

    const summary = await getInstructorRatingSummaryService(instructorId);

    res.json({
      success: true,
      data: summary,
    });
  }
);
