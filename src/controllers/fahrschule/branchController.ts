import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllBranches,
  getBranch as getSingleBranch,
  createBranch,
  updateBranch as patchBranch,
  deleteBranches,
  CreateBranchType,
} from "@/services/db/fahrschule/branches.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get branches
// route        GET api/v1/branches/
// @access      Private
// @ts-ignore
const getBranches: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllBranches();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get branch
// route        GET api/v1/branches/branch/id
// @access      Private
const getBranch: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.query;

    const record = await getSingleBranch(id);

    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register branches
// route        POST api/branches
// @access      Public
const registerBranch: RequestHandler<{}, {}, CreateBranchType> = asyncHandler(
  async (req, res, next) => {
    try {
      // Create branch with data
      const branch = await createBranch(req.body);

      res.status(201).json(branch);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE branches profile
// route        PATCH api/branches/branchId
// @access      private
const updateBranch: RequestHandler<{ id: string }, {}, Partial<CreateBranchType>> = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;

      const data = { ...req.body };
      // Patch branch with new data
      const updatedRecord = await patchBranch(id, data);

      res.status(200).json(updatedRecord);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Delete branches/destroy token. Branch/s id must be sent in array
// route        DELETE api/branches/branch
// @access      Public
const deleteBranch: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idArray = req.body.id;

    // Delete Record
    const deletedRecord = await deleteBranches(idArray);

    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.recordsDeleted(),
      records: idArray,
    });
  } catch (error) {
    next(error);
  }
});

export { registerBranch, updateBranch, deleteBranch, getBranches, getBranch };
