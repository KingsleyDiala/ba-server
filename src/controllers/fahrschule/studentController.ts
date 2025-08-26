import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllStudentsService,
  getStudentService,
  createStudentService,
  updateStudentService,
  deleteStudentsService,
  getStudentInstructorsService,
} from "@/services/db/fahrschule/students.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { UploadedFile } from "express-fileupload";

// @desc        Get students
// route        GET api/v1/students/
// @access      Private
// @ts-ignore
const getStudents: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllStudentsService();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get student
// route        GET api/v1/students/student/id
// @access      Private
const getStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { email }: { id?: string; email?: string } = req.query;
    const { id } = req.params;

    const record = await getStudentService({ id: id, email: email });
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register students
// route        POST api/students
// @access      Public
const registerStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const new_image = req.files?.new_image as UploadedFile | undefined;
    // Create student with data
    const student = await createStudentService({ ...req.body, new_image });

    res.status(201).json(student);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE students profile
// route        PATCH api/students/student
// @access      private
const updateStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const new_image = req.files?.new_image as UploadedFile | undefined;
    const data = { ...req.body, ...(new_image && { new_image }) };
    const { id } = req.params;
    // Patch student with new data
    const updatedRecord = await updateStudentService(id, data);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete students/destroy token. Student/s id must be sent in array
// route        DELETE api/students/student
// @access      Public
const deleteStudent: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idsArray = JSON.parse(req.body.ids);

    // Delete Record
    const deletedRecord = await deleteStudentsService(idsArray);

    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.recordsDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get available instructors withing a given time range
// route        GET api/v1/students/id/available-instructors?start=dateString&end=dateString
// @access      Private

const getStudentsInstructorsController: RequestHandler<
  { id: string },
  {},
  {},
  { start: string; end: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const { start, end } = req.query;
    const { id } = req.params;

    const records = await getStudentInstructorsService(id, {
      start: start,
      end: end,
    });
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

export {
  registerStudent,
  updateStudent,
  deleteStudent,
  getStudents,
  getStudent,
  getStudentsInstructorsController,
};
