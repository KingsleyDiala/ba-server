import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllBranches,
  getBranch as getSingleBranch,
  createBranch,
  updateBranch as patchBranch,
  deleteBranches,
  checkBranchExist,
} from "../../helper/db/fahrschule/branches.js";
import { generateUniqueAlphanumericID } from "../../helper/db/auxFunctions.js";
import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { Branch } from "@prisma/client";

// @desc        Get branches
// route        GET api/v1/branches/
// @access      Private
const getBranches: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllBranches();
  res.status(200).json(convertKeysToCamelCase(record));
});

// @desc        Get branch
// route        GET api/v1/branches/branch/id
// @access      Private
const getBranch: RequestHandler = asyncHandler(async (req, res) => {
  const { id, email }: { id?: string; email?: string } = req.query;

  const user = await checkBranchExist({ email: email, id: id });

  if (user) {
    const record = await getSingleBranch({ id: id, email: email });
    res.status(200).json(convertKeysToCamelCase(record[0]));
  } else {
    res.status(200).json({ message: "Record not found!" });
  }
});

// @desc        Register branches
// route        POST api/branches
// @access      Public
const registerBranch: RequestHandler = asyncHandler(async (req, res) => {

  // generate new id
  let branchID: string;
  let branchIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (branchIdExists) {
    branchID = generateUniqueAlphanumericID(20);
    branchIdExists = await checkBranchExist({ id: branchID });
  }


  const data: Branch = { ...req.body, id: branchID, is_active: JSON.parse(req.body.is_active) };

  // Create branch with data
  const branch = await createBranch(data);

  res.status(201).json(convertKeysToCamelCase(branch));
});

// @desc        UPDATE branches profile
// route        PATCH api/branches/branch
// @access      private
const updateBranch: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkBranchExist({ id: id });

  // Trow error if branch doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch branch with new data
  const updatedRecord = await patchBranch({ data: data, id: id });

  res.status(200).json(convertKeysToCamelCase(updatedRecord));
});

// @desc        Delete branches/destroy token. Branch/s id must be sent in array
// route        DELETE api/branches/branch
// @access      Public
const deleteBranch: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing branch IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkBranchExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteBranches(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

export {
  registerBranch,
  updateBranch,
  deleteBranch,
  getBranches,
  getBranch,
};
