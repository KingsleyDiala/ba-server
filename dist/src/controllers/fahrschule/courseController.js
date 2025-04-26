import asyncHandler from "express-async-handler";
import { getAllCourses, getCourse as getSingleCourse, createCourse, updateCourse as patchCourse, deleteCourses, getLessonChaptersService, } from "../../services/db/fahrschule/courses.js";
// @desc        Get courses
// route        GET api/v1/courses/
// @access      Private
// @ts-ignore
const getCourses = asyncHandler(async (req, res, next) => {
    try {
        const record = await getAllCourses();
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Get course
// route        GET api/v1/courses/course/id
// @access      Private
const getCourse = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        const record = await getSingleCourse(id);
        res.status(200).json(record[0]);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Register courses
// route        POST api/courses
// @access      Public
const registerCourse = asyncHandler(async (req, res, next) => {
    try {
        // Create course with data
        const newCourse = await createCourse({ payload: req.body });
        res.status(201).json(newCourse);
    }
    catch (error) {
        next(error);
    }
});
// @desc        UPDATE courses profile
// route        PATCH api/courses/course
// @access      private
const updateCourse = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.params;
        // Patch course with new data
        const updatedRecord = await patchCourse({ data: req.body, id: id });
        res.status(200).json(updatedRecord);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Delete courses/destroy token. Course/s id must be sent in array
// route        DELETE api/courses/course
// @access      Public
const deleteCourse = asyncHandler(async (req, res, next) => {
    try {
        const idArray = req.body.id;
        // Delete Record
        const deletedRecord = await deleteCourses(idArray);
        res.status(200).json({
            deleted: deletedRecord,
            message: "Record/s deleted successfully!",
            records: idArray,
        });
    }
    catch (error) {
        next(error);
    }
});
const getLessonChapterController = asyncHandler(async (req, res, next) => {
    try {
        const class_id = req.query.class_id?.split(",");
        const duplicate = req.query.duplicate
            ? JSON.parse(req.query.duplicate)
            : false;
        const record = await getLessonChaptersService({ class_id, duplicate });
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
export { registerCourse, updateCourse, deleteCourse, getCourses, getCourse, getLessonChapterController, };
//# sourceMappingURL=courseController.js.map