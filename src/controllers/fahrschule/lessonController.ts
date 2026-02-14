import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllLessonsService,
  getLessonService,
  createLessonService,
  updateLessonService,
  deleteLessonsService,
  getStudentTheoryLessonsService,
  getStudentTheoryLessonDetailService,
  getInstructorTheoryLessonsService,
} from "@/services/db/fahrschule/lessonService.js";
import { LessonBody } from "@/services/db/fahrschule/courses.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

/** Parse pagination params with safe defaults and bounds */
function parsePagination(query: { page?: unknown; limit?: unknown }): {
  page: number;
  limit: number;
} {
  const page = Math.max(1, parseInt(query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit as string) || 50));
  return { page, limit };
}

// @desc    Get all lessons
// @route   GET /api/v1/lessons
// @access  Private
const getLessonsController: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const record = await getAllLessonsService();
  res.status(200).json({
    success: true,
    message: rm.lesson.lessonsRetrieved(),
    data: record,
  });
});

// @desc    Get single lesson
// @route   GET /api/v1/lessons/:id
// @access  Private
const getLessonController: RequestHandler = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const record = await getLessonService(id);
  res.status(200).json({
    success: true,
    message: rm.lesson.retrieved(),
    data: record,
  });
});

// @desc    Create lesson
// @route   POST /api/v1/lessons
// @access  Private
const registerLesson: RequestHandler<{}, {}, LessonBody & { training_course_id: string }> =
  asyncHandler(async (req, res) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const newLesson = await createLessonService({ payload: req.body, language });
    res.status(201).json({
      success: true,
      message: rm.lesson.created(),
      data: newLesson,
    });
  });

// @desc    Update lesson
// @route   PUT /api/v1/lessons/:id
// @access  Private
const updateLessonController: RequestHandler<
  { id: string },
  {},
  Partial<LessonBody>
> = asyncHandler(async (req, res) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const updatedRecord = await updateLessonService({ data: req.body, id, language });
  res.status(200).json({
    success: true,
    message: rm.lesson.updated(),
    data: updatedRecord,
  });
});

// @desc    Delete lessons
// @route   DELETE /api/v1/lessons
// @access  Private
const deleteLessonController: RequestHandler<{}, {}, { ids: string[] }> = asyncHandler(
  async (req, res) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { ids } = req.body;
    const deletedRecord = await deleteLessonsService(ids);
    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.lessonsDeleted(),
      records: ids,
    });
  }
);

// @desc    Get student's theory lessons
// @route   GET /api/v1/fahrschule/students/:studentId/theory-lessons
// @access  Private (Student or Admin)
const getStudentTheoryLessonsController: RequestHandler = asyncHandler(async (req, res) => {
  const { studentId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  if (!studentId) {
    res.status(400).json({
      success: false,
      message: rm.error.general("student_id_required"),
    });
    return;
  }

  const { page, limit } = parsePagination(req.query);

  const result = await getStudentTheoryLessonsService(
    studentId,
    {
      status: req.query.status as "upcoming" | "past" | "all",
      class_id: req.query.class_id as string,
    },
    { page, limit }
  );

  res.status(200).json({
    success: true,
    data: result.data,
    meta: {
      total: result.total,
      upcoming_count: result.upcoming_count,
      past_count: result.past_count,
      completed_count: result.completed_count,
      page,
      limit,
    },
  });
});

// @desc    Get a single theory lesson detail for a student
// @route   GET /api/v1/fahrschule/students/:studentId/lessons/theory/:lessonId
// @access  Private (Student or Admin)
const getStudentTheoryLessonDetailController: RequestHandler = asyncHandler(async (req, res) => {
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

  const lesson = await getStudentTheoryLessonDetailService(lessonId, studentId);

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
});

// @desc    Get instructor's theory lessons
// @route   GET /api/v1/fahrschule/lessons/instructor-theory/:instructorId
// @access  Private (Instructor)
const getInstructorTheoryLessonsController: RequestHandler = asyncHandler(async (req, res) => {
  const { instructorId } = req.params;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  if (!instructorId) {
    res.status(400).json({
      success: false,
      message: rm.error.general("instructor_id_required"),
    });
    return;
  }

  // IDOR check: instructors can only view their own theory lessons
  const account = req.account;
  if (account?.entity_type === "INSTRUCTOR" && account.entity_id !== instructorId) {
    res.status(403).json({ success: false, message: rm.error.auth.accessDenied() });
    return;
  }

  const { page, limit } = parsePagination(req.query);

  const result = await getInstructorTheoryLessonsService(
    instructorId,
    {
      status: req.query.status as "upcoming" | "past" | "all",
    },
    { page, limit }
  );

  res.status(200).json({
    success: true,
    data: result.data,
    meta: {
      total: result.total,
      upcoming_count: result.upcoming_count,
      past_count: result.past_count,
      page,
      limit,
    },
  });
});

export {
  getLessonsController,
  getLessonController,
  registerLesson,
  updateLessonController,
  deleteLessonController,
  getStudentTheoryLessonsController,
  getStudentTheoryLessonDetailController,
  getInstructorTheoryLessonsController,
};
