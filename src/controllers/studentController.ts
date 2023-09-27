import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import pool from "../config/db.js";
import { checkRecordExists, generateUniqueID, getRecord, deleteRecord, getAllRecords } from "../helper/api/db.js";
import { getAllStudents, getStudent as getSingleStudent, createStudent } from "../helper/db/fahrschule/students.js";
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

  const data: Student = { ...req.body, id: userID, created_by: 1938345928 };

  // Make api request with data
  const student = await createStudent(data);

  res.status(201).json(student);
});


// @desc        UPDATE students profile
// route        PUT api/students/profile
// @access      private
const updateStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { first_name, last_name, email, id, telephone, address, city, postcode, birthday, gender } = req.body;

  const recordExist = await checkRecordExists({
    argument: id,
    tableName: "students",
    columnName: "student_id",
  });

  if (!recordExist) {
    res.status(400);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  } else {
    const updateRecord = await pool.query(
      `UPDATE students SET first_name = $1, last_name = $2, gender = $3, email=$4, telephone = $5, address = $6, city = $7, postcode = $8, birthday = $9 WHERE student_id = $10 RETURNING *`,
      [first_name, last_name, gender, email, telephone, address, city, postcode, birthday, id]
    );
    updateRecord
      ? res.status(200).json(updateRecord.rows)
      : res
          .status(404)
          .json({ message: "Something went wrong while updating record." });
  }
});

// @desc        Delete students/destroy token
// route        DELETE api/students/profile
// @access      Public
const deleteStudent: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const action = await deleteRecord({
    argument: `${id}`,
    table_name: "students",
    column_name: "student_id",
  });

  res.status(200).json(action);
});

export { registerStudent, updateStudent, deleteStudent, getStudents, getStudent };
