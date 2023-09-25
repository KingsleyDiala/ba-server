import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import pool from "../config/db.js";
import { checkRecordExists, generateUniqueID, getRecord, deleteRecord, getAllRecords } from "../helper/api/db.js";
import { getAllStudents, getStudent as getSingleStudent } from "../helper/db/fahrschule/students.js";
import { checkStudentExist } from "../helper/db/fahrschule/students.js";



// @desc        Get students
// route        POST api/students/profile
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
  const user = await checkStudentExist(email, id);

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
  interface bodyProps {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    id: string,
    telephone: string,
    address: string,
    city: string,
    postcode: string,
    birthday: string,
    gender: string,
  }
  const { first_name, last_name, email, telephone, address, city, postcode, birthday, gender }: bodyProps = req.body;

  // check that user doesn't exist in database
  if (
    await checkRecordExists({
      argument: `${email}`,
      tableName: "students",
      columnName: "email",
    })
  ) {
    res.status(400);
    throw new Error("A student with that email already exists in Database");
  }

  // generate new id
  const userID = await generateUniqueID({
    digits: 10,
    column_name: "student_id",
    table_name: "students",
  });

  const student = await pool.query(
    `INSERT INTO students
    (student_id, first_name, last_name, email, telephone, address, city, postcode, birthday, gender)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [userID, first_name, last_name, email,  telephone, address, city, postcode, birthday, gender]
  );

  res.status(201).json(student.rows);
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
