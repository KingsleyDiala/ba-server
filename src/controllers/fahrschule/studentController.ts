import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllStudents,
  getStudent as getSingleStudent,
  createStudent,
  updateStudent as patchStudent,
  deleteStudents,
  checkStudentExist,
  getStudentInstructorsService,
} from "../../services/db/fahrschule/students.js";
import { generateUniqueNumericalID } from "../../services/db/auxFunctions.js";
// import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { Student } from "@prisma/client";

// @desc        Get students
// route        GET api/v1/students/
// @access      Private
// @ts-ignore
const getStudents: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllStudents();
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

    const record = await getSingleStudent({ id: id, email: email });
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register students
// route        POST api/students
// @access      Public
const registerStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { email } = req.body;

  // check that user doesn't exist in database
  if (await checkStudentExist({ email: email })) {
    res.status(409);
    throw new Error("A student with that email already exists in Database.");
  }

  // generate new id
  let userID: string;
  let userExist: boolean = true;

  // Generate new id if id already assigned to a user.
  while (userExist) {
    userID = generateUniqueNumericalID(10);
    userExist = await checkStudentExist({ id: userID });
  }

  const data: Student = {
    ...req.body,
    id: userID,
    visual_aid: JSON.parse(req.body.visual_aid),
  };

  // Create student with data
  const student = await createStudent(data);

  res.status(201).json(student);
});

// @desc        UPDATE students profile
// route        PATCH api/students/student
// @access      private
const updateStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const recordExist = await checkStudentExist({ id: id });

  // Trow error if student doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch student with new data
  const updatedRecord = await patchStudent({ data: data, id: id });

  res.status(200).json(updatedRecord);
});

// @desc        Delete students/destroy token. Student/s id must be sent in array
// route        DELETE api/students/student
// @access      Public
const deleteStudent: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing student IDs.");
  }

  for (const id of idsArray) {
    const recordExist = await checkStudentExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteStudents(idsArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
  });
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
