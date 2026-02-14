import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { TrainingCourseStatus } from "@prisma/client";
import {
  getAllCourses,
  getCourse as getSingleCourse,
  createCourse,
  updateCourse as patchCourse,
  deleteCourses,
  LessonBody,
  getLessonChaptersService,
} from "@/services/db/fahrschule/courses.js";
import { CreateCourseBody } from "@/utils/fahrschule/course.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BadRequestError } from "@/middleware/appError.js";

// @desc        Get courses
// route        GET api/v1/courses/
// @access      Private
// @ts-ignore
const getCourses: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const record = await getAllCourses();
    res.status(200).json({
      success: true,
      message: rm.course.coursesRetrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get course
// route        GET api/v1/courses/course/id
// @access      Private
const getCourse: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id }: { id?: string } = req.params;
    const record = await getSingleCourse(id);
    res.status(200).json({
      success: true,
      message: rm.course.retrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Register courses
// route        POST api/courses
// @access      Public
const registerCourse: RequestHandler<{}, {}, CreateCourseBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      // Create course with data
      const newCourse = await createCourse({ payload: req.body });

      res.status(201).json({
        success: true,
        message: rm.course.created(),
        data: newCourse,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE courses profile
// route        PATCH api/courses/course
// @access      private
const updateCourse: RequestHandler<
  { id: string },
  {},
  Partial<
    CreateCourseBody & {
      status?: TrainingCourseStatus;
      archived_at?: string;
      deleted_at?: string;
      lesson?: LessonBody;
    }
  >
> = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;

    // Patch course with new data
    const updatedRecord = await patchCourse({ data: req.body, id: id });

    res.status(200).json({
      success: true,
      message: rm.course.updated(),
      data: updatedRecord,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Delete courses/destroy token. Course/s id must be sent in array
// route        DELETE api/courses/course
// @access      Public
const deleteCourse: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idArray = req.body.ids;
    // Delete Record
    const deletedRecord = await deleteCourses(idArray);

    res.status(200).json({
      success: true,
      deleted: deletedRecord,
      message: rm.course.coursesDeleted(),
      records: idArray,
    });
  } catch (error) {
    next(error);
  }
});

const getLessonChapterController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Handle both string and array cases for class_id query parameter
    let class_id: string[] = [];
    if (req.query.class_id) {
      if (Array.isArray(req.query.class_id)) {
        // If it's already an array, use it directly
        class_id = req.query.class_id as string[];
      } else if (typeof req.query.class_id === "string") {
        // If it's a string, split it by comma
        class_id = req.query.class_id.split(",");
      }
    }

    let duplicate = false;
    if (req.query.duplicate) {
      try {
        duplicate = JSON.parse(req.query.duplicate as string);
      } catch {
        throw new BadRequestError("Invalid duplicate parameter - must be 'true' or 'false'");
      }
    }

    const record = await getLessonChaptersService({ class_id, duplicate });
    res.status(200).json({
      success: true,
      message: rm.lesson.chaptersRetrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerCourse,
  updateCourse,
  deleteCourse,
  getCourses,
  getCourse,
  getLessonChapterController,
};
