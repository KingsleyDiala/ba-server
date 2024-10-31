import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllBenefactors,
  getBenefactor as getSingleBenefactor,
  createBenefactor,
  updateBenefactor as patchBenefactor,
  deleteBenefactors,
  checkBenefactorExist,
} from "../../services/db/fahrschule/benefactors.js";
import { generateUniqueNumericalID } from "../../services/db/auxFunctions.js";

// Types
import { Benefactor } from "@prisma/client";

// @desc        Get benefactors
// route        GET api/v1/benefactors/
// @access      Private
// @ts-ignore
const getBenefactors: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllBenefactors();
  res.status(200).json(record);
});

// @desc        Get benefactor
// route        GET api/v1/benefactors/benefactor/id
// @access      Private
const getBenefactor: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.params;

  if (!id) {
    res.status(400);
    throw new Error("ID is required to get record!");
  }

  const record = await checkBenefactorExist({ id: id });

  if (record) {
    const record = await getSingleBenefactor({ id: id });
    res.status(200).json(record[0]);
  } else {
    res.status(404).json({ message: "Record not found!" });
  }
});

// @desc        Register benefactors
// route        POST api/benefactors
// @access      Public
const registerBenefactor: RequestHandler = asyncHandler(async (req, res) => {
  // Check if benefactor already exists
  const recordExist = await checkBenefactorExist({ email: req.body.email });

  if (recordExist) {
    res.status(400);
    throw new Error("Benefactor already exists!");
  }

  // generate new id
  let benefactorID: string;
  let benefactorIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (benefactorIdExists) {
    benefactorID = generateUniqueNumericalID(10);
    benefactorIdExists = await checkBenefactorExist({ id: benefactorID });
  }

  // Create new benefactor object to be saved in database
  const data: Benefactor = {
    ...req.body,
    id: benefactorID,
  };

  // Create benefactor with data
  const newBenefactor = await createBenefactor(data);

  res.status(201).json(newBenefactor);
});

// @desc        UPDATE benefactors profile
// route        PATCH api/benefactors/benefactor
// @access      private
const updateBenefactor: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkBenefactorExist({ id: id });

  // Trow error if benefactor doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch benefactor with new data
  const updatedRecord = await patchBenefactor({ data: data, id: id });

  res.status(200).json(updatedRecord);
});

// @desc        Delete benefactors/destroy token. Benefactor/s id must be sent in array
// route        DELETE api/benefactors/benefactor
// @access      Public
const deleteBenefactor: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing benefactor IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkBenefactorExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteBenefactors(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

export {
  registerBenefactor,
  updateBenefactor,
  deleteBenefactor,
  getBenefactors,
  getBenefactor,
};
