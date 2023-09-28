import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import pool from "../config/db.js";
import { checkRecordExists, generateUniqueID, getRecord, deleteRecord, getAllRecords } from "../helper/api/db.js";
import { getAllStudents, getStudent as getSingleStudent, createStudent, updateStudent as patchStudent, deleteStudents } from "../helper/db/fahrschule/students.js";
import { checkStudentExist } from "../helper/db/fahrschule/students.js";
import { generateUniqueNumericalID } from "../helper/db/general.js";

// Types
import { registerStudentRequestType } from "../types/api/studentController.js";
import { Student } from "@prisma/client";



// @desc        Get students
// route        GET api/students/
// @access      Private
const getStudents: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllStudents();
  res.status(200).json(record);
});

// @desc        Get student
// route        POST api/students/profile
// @access      Private
const getStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { id, email } = req.body;
  const user = await checkStudentExist({email:email, id: id});

  if (user) {
    const record = await getSingleStudent(id);
    res.status(200).json(record);
  } else {
    res.status(404).json({ message: 'Record not found!' });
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
  };

  const data: Student = { ...req.body, id: userID };

  // Create student with data
  const student = await createStudent(data);

  res.status(201).json(student);
});


// @desc        UPDATE students profile
// route        PATCH api/students/student
// @access      private
const updateStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkStudentExist({ id: id });

  // Trow error if student doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  } 

  const data = { ...req.body }
  // Patch student with new data
  const updatedRecord = await patchStudent({ data: data, id: id });
  
  res.status(200).json(updatedRecord)
});

// @desc        Delete students/destroy token. Student/s id must be sent in array
// route        DELETE api/students/student
// @access      Public
const deleteStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { ids }: { ids?: string[] } = req.body;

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

  res.status(200).json(deletedRecord);
});

export { registerStudent, updateStudent, deleteStudent, getStudents, getStudent };