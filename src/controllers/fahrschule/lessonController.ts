import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllLessonsService,
  getLessonService,
  createLessonService,
  updateLessonService,
  deleteLessonsService,
} from "@/services/db/fahrschule/lessonService.js";
import { LessonBody } from "@/services/db/fahrschule/courses.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc    Get all lessons
// @route   GET /api/v1/lessons
// @access  Private
const getLessonsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const record = await getAllLessonsService();
    res.status(200).json({
      success: true,
      message: rm.lesson.lessonsRetrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get single lesson
// @route   GET /api/v1/lessons/:id
// @access  Private
const getLessonController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const record = await getLessonService(id);
    res.status(200).json({
      success: true,
      message: rm.lesson.retrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Create lesson
// @route   POST /api/v1/lessons
// @access  Private
const registerLesson: RequestHandler<{}, {}, LessonBody & { training_course_id: string }> =
  asyncHandler(async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const newLesson = await createLessonService({ payload: req.body, language });
      res.status(201).json({
        success: true,
        message: rm.lesson.created(),
        data: newLesson,
      });
    } catch (error) {
      next(error);
    }
  });

// @desc    Update lesson
// @route   PUT /api/v1/lessons/:id
// @access  Private
const updateLessonController: RequestHandler<
  { id: string },
  {},
  Partial<LessonBody>
> = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const updatedRecord = await updateLessonService({ data: req.body, id, language });
    res.status(200).json({
      success: true,
      message: rm.lesson.updated(),
      data: updatedRecord,
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Delete lessons
// @route   DELETE /api/v1/lessons
// @access  Private
const deleteLessonController: RequestHandler<{}, {}, { ids: string[] }> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const { ids } = req.body;
      const deletedRecord = await deleteLessonsService(ids);
      res.status(200).json({
        deleted: deletedRecord,
        message: rm.general.lessonsDeleted(),
        records: ids,
      });
    } catch (error) {
      next(error);
    }
  }
);

export {
  getLessonsController,
  getLessonController,
  registerLesson,
  updateLessonController,
  deleteLessonController,
};
