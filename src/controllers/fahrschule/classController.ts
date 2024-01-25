import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllClasses,
  getClass as getSingleClass,
  createClass,
  updateClass as patchClass,
  deleteClasses,
  checkClassExist,
} from "../../helper/db/fahrschule/classes.js";
import { generateUniqueAlphanumericID } from "../../helper/db/auxFunctions.js";
import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { Class } from "@prisma/client";

// @desc        Get classes
// route        GET api/v1/classes/
// @access      Private
const getClasses: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllClasses();
  res.status(200).json(convertKeysToCamelCase(record));
});

// @desc        Get class
// route        GET api/v1/classes/class/id
// @access      Private
const getClass: RequestHandler = asyncHandler(async (req, res) => {
  const { id, email }: { id?: string; email?: string } = req.query;

  const user = await checkClassExist({ id: id });

  if (user) {
    const record = await getSingleClass({ id: id, email: email });
    res.status(200).json(convertKeysToCamelCase(record[0]));
  } else {
    res.status(200).json({ message: "Record not found!" });
  }
});

// @desc        Register classes
// route        POST api/classes
// @access      Public
const registerClass: RequestHandler = asyncHandler(async (req, res) => {
  // generate new id
  let classID: string;
  let classIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (classIdExists) {
    classID = generateUniqueAlphanumericID(20);
    classIdExists = await checkClassExist({ id: classID });
  }

  const data: Class = {
    ...req.body,
    id: classID,
    is_active: JSON.parse(req.body.is_active),
  };

  // Create class with data
  const newClass = await createClass(data);

  res.status(201).json(convertKeysToCamelCase(newClass));
});

// @desc        UPDATE classes profile
// route        PATCH api/classes/class
// @access      private
const updateClass: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkClassExist({ id: id });

  // Trow error if class doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch class with new data
  const updatedRecord = await patchClass({ data: data, id: id });

  res.status(200).json(convertKeysToCamelCase(updatedRecord));
});

// @desc        Delete classes/destroy token. Class/s id must be sent in array
// route        DELETE api/classes/class
// @access      Public
const deleteClass: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing class IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkClassExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteClasses(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

export { registerClass, updateClass, deleteClass, getClasses, getClass };