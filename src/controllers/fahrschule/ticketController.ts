import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getTicket as getSingleTicket,
  getAllTickets,
  checkTicketExist,
  createTicket,
  updateTicket as patchTicket,
  deleteTickets,
} from "../../services/db/fahrschule/tickets.js";
import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { Ticket } from "@prisma/client";
import { generateUniqueNumericalID } from "../../services/db/auxFunctions.js";

// @desc        Get tickets
// route        POST api/v1/fahrschule/tickets
// @access      Private
// @ts-ignore
const getTickets: RequestHandler = asyncHandler(async (req, res) => {
  const records = await getAllTickets();
  res.status(200).json(convertKeysToCamelCase(records));
});

// @desc        Get single ticket
// route        POST api/v1/fahrschule/tickets/ticket
// @access      Private
const getTicket: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.query;

  // check if id is sent
  if (!id) {
    res.status(400);
    throw new Error("No record id specified");
  }

  const record = await getSingleTicket(id);
  res.status(200).json(convertKeysToCamelCase(record[0]));
});

// @desc        Register tickets/set token
// route        POST api/v1/tickets
// @access      Public
const registerTicket: RequestHandler = asyncHandler(async (req, res) => {
  // Confirm that data is sent with request
  if (!req.body) {
    res.status(400);
    throw new Error("No data sent to server");
  }

  // generate new id
  let userID: string;
  let ticketExists: boolean = true;

  // Generate new id for ticket and check that id is unique.
  while (ticketExists) {
    userID = generateUniqueNumericalID(10);
    ticketExists = await checkTicketExist(userID);
  }

  const parsedPrice = parseFloat(req.body.price);
  const parsedUnits = parseInt(req.body.units);
  const parsedPaid = req.body.paid === "true";

  const data: Ticket = {
    ...req.body,
    id: userID,
    price: parsedPrice,
    units: parsedUnits,
    paid: parsedPaid,
  };

  // Create a new ticket with data
  const ticket = await createTicket(data);

  res.status(201).json(convertKeysToCamelCase(ticket));
});

// @desc        UPDATE ticket details
// route        PUT api/v1/tickets/ticket
// @access      private
const updateTicket: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id: string } = req.body;

  const recordExist = await checkTicketExist(id);

  // Trow error if student doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(
      `Record not found! Cannot update record with the id: ${id}.`
    );
  }

  // Parse the data
  const parsedPrice = parseFloat(req.body.price);
  const parsedUnits = parseInt(req.body.units);
  const parsedPaid = req.body.paid === "true";

  const data: Ticket = {
    ...req.body,
    price: parsedPrice,
    units: parsedUnits,
    paid: parsedPaid,
  };
  // Patch student with new data
  const updatedTicket = await patchTicket(data);

  res.status(200).json(convertKeysToCamelCase(updatedTicket));
});

// @desc        Delete tickets
// route        DELETE api/tickets/ticket
// @access      Public
const deleteTicket: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray: string[] = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing student IDs.");
  }

  for (const id of idsArray) {
    const recordExist = await checkTicketExist(id);

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(
        `Record not found! Cannot delete record with the ID: ${id}.`
      );
    }
  }
  // Delete Record
  const deletedRecord = await deleteTickets(idsArray);

  res.status(200).json(deletedRecord);
});

export { registerTicket, updateTicket, deleteTicket, getTickets, getTicket };
