/**
 * ADK Controller (Ausbildungsdiagrammkarte)
 *
 * REST endpoints for managing the digital training diagram card:
 * - Curriculum topics (CRUD)
 * - Per-lesson topic ratings
 * - Student progress aggregation
 * - Grundfahraufgaben checklist
 * - ADK settings
 */

import { Request, RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import {
  getAdkCurriculum,
  getAdkTopic,
  createCustomTopic,
  updateCustomTopic,
  deleteCustomTopic,
  createAdkTopicRatings,
  getAdkRatingsForAppointment,
  updateAdkTopicRating,
  deleteAdkTopicRating,
  getStudentAdkProgress,
  getGrundfahraufgabenChecklist,
  getAdkSettings,
  generateAdkPdf,
} from "@/services/db/fahrschule/adkService.js";

// =============================================================================
// Types
// =============================================================================

interface AuthenticatedRequest extends Request {
  account?: {
    id: string;
    email: string;
    entity_type: string;
    entity_id: string;
    instructor_id?: string;
    role?: string;
    branch_id?: string;
    entity?: {
      branch_id?: string;
    };
  };
}

// ============================================================================
// Curriculum Endpoints
// ============================================================================

/**
 * GET /adk/curriculum
 * Get all ADK curriculum topics, optionally filtered by class
 */
export const getCurriculum: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const classId = req.query.class_id as string | undefined;

  const curriculum = await getAdkCurriculum(classId);

  res.status(200).json({
    success: true,
    message: rm.adk?.curriculumRetrieved?.() || "Curriculum retrieved successfully",
    data: curriculum,
  });
});

/**
 * GET /adk/curriculum/:topicId
 * Get a single curriculum topic
 */
export const getTopic: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { topicId } = req.params;

  const topic = await getAdkTopic(topicId, language);

  res.status(200).json({
    success: true,
    message: rm.adk?.topicRetrieved?.() || "Topic retrieved successfully",
    data: topic,
  });
});

/**
 * POST /adk/curriculum
 * Create a custom (non-official) curriculum topic
 */
export const createTopic: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const topic = await createCustomTopic({
    stage: req.body.stage,
    topicNumber: req.body.topic_number,
    nameDe: req.body.name_de,
    nameEn: req.body.name_en,
    descriptionDe: req.body.description_de,
    descriptionEn: req.body.description_en,
    isGrundfahraufgabe: req.body.is_grundfahraufgabe,
    applicableClasses: req.body.applicable_classes,
  });

  res.status(201).json({
    success: true,
    message: rm.adk?.topicCreated?.() || "Topic created successfully",
    data: topic,
  });
});

/**
 * PATCH /adk/curriculum/:topicId
 * Update a custom topic (official topics cannot be modified)
 */
export const updateTopic: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { topicId } = req.params;

  const topic = await updateCustomTopic(
    topicId,
    {
      stage: req.body.stage,
      topicNumber: req.body.topic_number,
      nameDe: req.body.name_de,
      nameEn: req.body.name_en,
      descriptionDe: req.body.description_de,
      descriptionEn: req.body.description_en,
      isGrundfahraufgabe: req.body.is_grundfahraufgabe,
      applicableClasses: req.body.applicable_classes,
    },
    language
  );

  res.status(200).json({
    success: true,
    message: rm.adk?.topicUpdated?.() || "Topic updated successfully",
    data: topic,
  });
});

/**
 * DELETE /adk/curriculum/:topicId
 * Soft-delete a custom topic (official topics cannot be deleted)
 */
export const deleteTopic: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { topicId } = req.params;

  await deleteCustomTopic(topicId, language);

  res.status(200).json({
    success: true,
    message: rm.adk?.topicDeleted?.() || "Topic deleted successfully",
  });
});

// ============================================================================
// Rating Endpoints
// ============================================================================

/**
 * POST /adk/appointments/:appointmentId/ratings
 * Batch create ADK topic ratings for a completed lesson
 */
export const createRatings: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { appointmentId } = req.params;
  const account = (req as AuthenticatedRequest).account;

  // The instructor ID comes from the authenticated user's linked instructor profile
  const instructorId = account?.instructor_id || account?.entity_id;
  if (!instructorId) {
    res.status(403).json({
      success: false,
      message: "Instructor profile not found",
    });
    return;
  }

  const { student_id, class_id, ratings } = req.body;

  const result = await createAdkTopicRatings(
    appointmentId,
    student_id,
    class_id,
    instructorId,
    ratings.map((r: any) => ({
      topicId: r.topic_id,
      rating: r.rating,
      note: r.note,
    })),
    language
  );

  res.status(201).json({
    success: true,
    message: rm.adk?.ratingsCreated?.() || "Ratings saved successfully",
    data: { count: result.count },
  });
});

/**
 * GET /adk/appointments/:appointmentId/ratings
 * Get all ADK ratings for a specific appointment
 */
export const getAppointmentRatings: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { appointmentId } = req.params;

  const ratings = await getAdkRatingsForAppointment(appointmentId);

  res.status(200).json({
    success: true,
    message: rm.adk?.ratingsRetrieved?.() || "Ratings retrieved successfully",
    data: ratings,
  });
});

/**
 * PATCH /adk/ratings/:ratingId
 * Update a single rating
 */
export const updateRating: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { ratingId } = req.params;
  const account = (req as AuthenticatedRequest).account;
  const instructorId = account?.instructor_id || account?.entity_id;

  const rating = await updateAdkTopicRating(
    ratingId,
    instructorId!,
    {
      rating: req.body.rating,
      note: req.body.note,
    },
    language
  );

  res.status(200).json({
    success: true,
    message: rm.adk?.ratingUpdated?.() || "Rating updated successfully",
    data: rating,
  });
});

/**
 * DELETE /adk/ratings/:ratingId
 * Delete a single rating
 */
export const deleteRating: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { ratingId } = req.params;
  const account = (req as AuthenticatedRequest).account;
  const instructorId = account?.instructor_id || account?.entity_id;

  await deleteAdkTopicRating(ratingId, instructorId!, language);

  res.status(200).json({
    success: true,
    message: rm.adk?.ratingDeleted?.() || "Rating deleted successfully",
  });
});

// ============================================================================
// Progress Endpoints
// ============================================================================

/**
 * GET /adk/students/:studentId/progress
 * Get aggregated ADK progress for a student
 */
export const getStudentProgress: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { studentId } = req.params;
  const classId = req.query.class_id as string;

  if (!classId) {
    res.status(400).json({
      success: false,
      message: "class_id query parameter is required",
    });
    return;
  }

  // Check if notes should be visible (for student accounts)
  const account = (req as AuthenticatedRequest).account;
  const isStudent = account?.role === "student" || account?.entity_type === "student";
  const settings = await getAdkSettings();
  const includeNotes = isStudent ? settings.studentNotesVisible : true;

  const progress = await getStudentAdkProgress(studentId, classId, includeNotes);

  res.status(200).json({
    success: true,
    message: rm.adk?.progressRetrieved?.() || "Progress retrieved successfully",
    data: progress,
  });
});

/**
 * GET /adk/students/:studentId/grundfahraufgaben
 * Get Grundfahraufgaben checklist for exam preparation
 */
export const getStudentGrundfahraufgaben: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);
  const { studentId } = req.params;
  const classId = req.query.class_id as string;

  if (!classId) {
    res.status(400).json({
      success: false,
      message: "class_id query parameter is required",
    });
    return;
  }

  const account = (req as AuthenticatedRequest).account;
  const isStudent = account?.role === "student" || account?.entity_type === "student";
  const settings = await getAdkSettings();
  const includeNotes = isStudent ? settings.studentNotesVisible : true;

  const checklist = await getGrundfahraufgabenChecklist(studentId, classId, includeNotes);

  res.status(200).json({
    success: true,
    message:
      rm.adk?.grundfahraufgabenRetrieved?.() ||
      "Grundfahraufgaben checklist retrieved successfully",
    data: checklist,
  });
});

// ============================================================================
// Settings Endpoint
// ============================================================================

/**
 * GET /adk/settings
 * Get ADK feature settings
 */
export const getSettings: RequestHandler = asyncHandler(async (_req, res) => {
  const settings = await getAdkSettings();

  res.status(200).json({
    success: true,
    data: settings,
  });
});

// ============================================================================
// PDF Endpoint
// ============================================================================

/**
 * GET /adk/students/:studentId/pdf
 * Generate and download the ADK as a PDF
 */
export const getStudentPdf: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const { studentId } = req.params;
  const classId = req.query.class_id as string;
  const branchId = req.query.branch_id as string;

  if (!classId) {
    res.status(400).json({ success: false, message: "class_id is required" });
    return;
  }

  // Resolve branchId: prefer query param, fallback to account's branch
  const account = (req as AuthenticatedRequest).account;
  const resolvedBranchId = branchId || account?.branch_id || account?.entity?.branch_id;

  if (!resolvedBranchId) {
    res.status(400).json({ success: false, message: "branch_id is required" });
    return;
  }

  // Notes visibility: always include for staff, respect setting for students
  const isStudent = account?.role === "student" || account?.entity_type === "student";
  const settings = await getAdkSettings();
  const includeNotes = isStudent ? settings.studentNotesVisible : true;

  const { buffer, filename } = await generateAdkPdf(
    studentId,
    classId,
    resolvedBranchId,
    includeNotes,
    language
  );

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", buffer.length);
  res.end(buffer);
});
