import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import pool from "../config/db.js";
import {
  checkRecordExists,
  generateUniqueID,
  getRecord,
  deleteRecord,
  getAllRecords,
  getJoinedRecords,
} from "../helper/api/db.js";


// @desc        Get tickets
// route        POST api/tickets
// @access      Private
const getTickets: RequestHandler = asyncHandler(async (req, res) => {
  const records = await getJoinedRecords('tickets', 'students', 'student_id');
  
  res.status(200).json(records);
});


// @desc        Get ticket
// route        POST api/tickets/profile
// @access      Private
const getTicket: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;
  const record = await getRecord({
    argument: id,
    table_name: "tickets",
    column_name: "ticket_id",
  });
  res.status(200).json(record);
});

// @desc        Register tickets/set token
// route        POST api/tickets
// @access      Public
const registerTicket: RequestHandler = asyncHandler(async (req, res) => {
  interface bodyProps {
    units: number,
    drive_type: string,
    price: number,
    comment: string,
    paid: boolean,
    student_id: number,
    payment_method: string,
  }
  const {
    units, drive_type, price, comment, paid, student_id, payment_method
  }: bodyProps = req.body;

  // Checks if student with the provided id is valid
  const student = await checkRecordExists({ argument: `${student_id}`, tableName: 'students', columnName: 'student_id' });

  // Reject if student invalid
  if (!student) {
    res.status(402)
    throw new Error(`Cannot create ticket for student of id ${student_id}`);
  }

  // generate new id
  const ID = await generateUniqueID({
    digits: 10,
    column_name: "ticket_id",
    table_name: "tickets",
  });

  const ticket = await pool.query(
    `INSERT INTO tickets
    (ticket_id, units, drive_type, price, comment, paid, student_id, payment_method)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [
      ID, units, drive_type, price, comment, paid, student_id, payment_method
    ]
  );

  res.status(201).json(ticket.rows);
});

// @desc        UPDATE tickets profile
// route        PUT api/tickets/profile
// @access      private
const updateTicket: RequestHandler = asyncHandler(async (req, res) => {
  const { id, units, drive_type, price, comment, paid, student_id, payment_method } = req.body;

  const recordExist = await checkRecordExists({
    argument: id,
    tableName: "tickets",
    columnName: "ticket_id",
  });

  if (!recordExist) {
    res.status(400);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  } else {
    const updateRecord = await pool.query(
      `UPDATE tickets SET units = $2, drive_type = $3, price=$4, comment = $5, paid = $6, student_id = $7, payment_method = $8 WHERE ticket_id = $1 RETURNING *`,
      [id, units, drive_type, price, comment, paid, student_id, payment_method]
    );

    if (!updateRecord) {
      res.status(402);
      throw new Error("Something went wrong while updating record.");
    }

    res.status(200).json(updateRecord.rows);
  }
});

// @desc        Delete tickets/destroy token
// route        DELETE api/tickets/profile
// @access      Public
const deleteTicket: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const action = await deleteRecord({
    argument: `${id}`,
    table_name: "tickets",
    column_name: "ticket_id",
  });

  res.status(200).json(action);
});

export { registerTicket, updateTicket, deleteTicket, getTickets, getTicket };
