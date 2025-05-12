import asyncHandler from "express-async-handler";
import { getAllLessonsService, getLessonService, createLessonService, updateLessonService, deleteLessonsService, } from "../../../src/services/db/fahrschule/lessonService.js";
// @desc    Get all lessons
// @route   GET /api/v1/lessons
// @access  Private
const getLessonsController = asyncHandler(async (_, res, next) => {
    try {
        const record = await getAllLessonsService();
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
// @desc    Get single lesson
// @route   GET /api/v1/lessons/:id
// @access  Private
const getLessonController = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        const record = await getLessonService(id);
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
// @desc    Create lesson
// @route   POST /api/v1/lessons
// @access  Private
const registerLesson = asyncHandler(async (req, res, next) => {
    try {
        const newLesson = await createLessonService({ payload: req.body });
        res.status(201).json(newLesson);
    }
    catch (error) {
        next(error);
    }
});
// @desc    Update lesson
// @route   PUT /api/v1/lessons/:id
// @access  Private
const updateLessonController = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        const updatedRecord = await updateLessonService({ data: req.body, id });
        res.status(200).json(updatedRecord);
    }
    catch (error) {
        next(error);
    }
});
// @desc    Delete lessons
// @route   DELETE /api/v1/lessons
// @access  Private
const deleteLessonController = asyncHandler(async (req, res, next) => {
    try {
        const { ids } = req.body;
        const deletedRecord = await deleteLessonsService(ids);
        res.status(200).json({
            deleted: deletedRecord,
            message: "Lesson(s) deleted successfully!",
            records: ids,
        });
    }
    catch (error) {
        next(error);
    }
});
export { getLessonsController, getLessonController, registerLesson, updateLessonController, deleteLessonController, };
//# sourceMappingURL=lessonController.js.map