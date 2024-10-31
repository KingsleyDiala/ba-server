import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTuvs,
  getTuv as getSingleTuv,
  createTuv,
  updateTuv as patchTuv,
  deleteTuvs,
  checkTuvExist,
} from "../../services/db/fahrschule/tuvs.js";
import { generateUniqueAlphanumericID } from "../../services/db/auxFunctions.js";
import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { Tuv } from "@prisma/client";

// @desc        Get tuvs
// route        GET api/v1/tuvs/
// @access      Private
// @ts-ignore
const getTuvs: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllTuvs();
  res.status(200).json(convertKeysToCamelCase(record));
});

// @desc        Get tuv
// route        GET api/v1/tuvs/tuv/id
// @access      Private
const getTuv: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.query;

  const user = await checkTuvExist({ id: id });

  if (user) {
    const record = await getSingleTuv({ id: id });
    res.status(200).json(convertKeysToCamelCase(record[0]));
  } else {
    res.status(200).json({ message: "Record not found!" });
  }
});

// @desc        Register tuvs
// route        POST api/tuvs
// @access      Public
const registerTuv: RequestHandler = asyncHandler(async (req, res) => {
  // generate new id
  let tuvID: string;
  let tuvIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (tuvIdExists) {
    tuvID = generateUniqueAlphanumericID(20);
    tuvIdExists = await checkTuvExist({ id: tuvID });
  }

  const data: Tuv = {
    ...req.body,
    id: tuvID,
    is_active: JSON.parse(req.body.is_active),
  };

  // Create tuv with data
  const tuv = await createTuv(data);

  res.status(201).json(convertKeysToCamelCase(tuv));
});

// @desc        UPDATE tuvs profile
// route        PATCH api/tuvs/tuv
// @access      private
const updateTuv: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkTuvExist({ id: id });

  // Trow error if tuv doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch tuv with new data
  const updatedRecord = await patchTuv({ data: data, id: id });

  res.status(200).json(convertKeysToCamelCase(updatedRecord));
});

// @desc        Delete tuvs/destroy token. Tuv/s id must be sent in array
// route        DELETE api/tuvs/tuv
// @access      Public
const deleteTuv: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing tuv IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkTuvExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteTuvs(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

export { registerTuv, updateTuv, deleteTuv, getTuvs, getTuv };
