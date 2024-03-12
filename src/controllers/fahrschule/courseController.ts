import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllCourses,
  getCourse as getSingleCourse,
  createCourse,
  updateCourse as patchCourse,
  deleteCourses,
  checkCourseExist,
} from "../../helper/db/fahrschule/courses.js";
import { generateUniqueNumericalID } from "../../helper/db/auxFunctions.js";
import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { TrainingCourse } from "@prisma/client";
import type { Class } from "@prisma/client";

// @desc        Get courses
// route        GET api/v1/courses/
// @access      Private
const getCourses: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllCourses();
  res.status(200).json(convertKeysToCamelCase(record));
});

// @desc        Get course
// route        GET api/v1/courses/course/id
// @access      Private
const getCourse: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.params;

  if (!id) {
    res.status(400);
    throw new Error("ID is required to get record!");
  };

  const record = await checkCourseExist({ id: id });

  if (record) {
    const record = await getSingleCourse({ id: id });
    res.status(200).json(convertKeysToCamelCase(record[0]));
  } else {
    res.status(404).json({ message: "Record not found!" });
  };
});

// @desc        Register courses
// route        POST api/courses
// @access      Public
const registerCourse: RequestHandler = asyncHandler(async (req, res) => {
  // generate new id
  let courseID: string;
  let courseIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (courseIdExists) {
    courseID = generateUniqueNumericalID(10);
    courseIdExists = await checkCourseExist({ id: courseID });
  }

  type classObjectType = {
    id: string;
  }

  // Create data object
  function classesObject(array: string[]): classObjectType[] {
    const obj: classObjectType[] = array.map((item) => ({ id: item }));
    return obj;
  };

  // Create new course object to be saved in database
  const data: TrainingCourse = {
    ...req.body,
    overbooking: JSON.parse(req.body.overbooking),
    bookable_online: JSON.parse(req.body.bookable_online),
    classes: { connect: classesObject(req.body.classes) },
    id: courseID,
  };

  // Create course with data
  const newCourse = await createCourse(data);

  res.status(201).json(convertKeysToCamelCase(newCourse));
});

// @desc        UPDATE courses profile
// route        PATCH api/courses/course
// @access      private
const updateCourse: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkCourseExist({ id: id });

  // Trow error if course doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch course with new data
  const updatedRecord = await patchCourse({ data: data, id: id });

  res.status(200).json(convertKeysToCamelCase(updatedRecord));
});

// @desc        Delete courses/destroy token. Course/s id must be sent in array
// route        DELETE api/courses/course
// @access      Public
const deleteCourse: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing course IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkCourseExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteCourses(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

export { registerCourse, updateCourse, deleteCourse, getCourses, getCourse };
