import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTuvs,
  getTuv as getSingleTuv,
  createTuv,
  updateTuv as patchTuv,
  deleteTuvs,
} from "@/services/db/fahrschule/tuvs.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get tuvs
// route        GET api/v1/tuvs/
// @access      Private
// @ts-ignore
const getTuvs: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllTuvs();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get tuv
// route        GET api/v1/tuvs/tuv/id
// @access      Private
const getTuv: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.query;

    const record = await getSingleTuv(id);
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register tuvs
// route        POST api/tuvs
// @access      Public
const registerTuv: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    // Create tuv with data
    const tuv = await createTuv(req.body);

    res.status(201).json(tuv);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE tuvs profile
// route        PATCH api/tuvs/tuv
// @access      private
const updateTuv: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id, ...rest } = req.body;

    const updatedRecord = await patchTuv(id, rest);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete tuvs/destroy token. Tuv/s id must be sent in array
// route        DELETE api/tuvs/tuv
// @access      Public
const deleteTuv: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idArray = req.body.id;
    // Delete Record
    const deletedRecord = await deleteTuvs(idArray);

    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.recordsDeleted(),
      records: idArray,
    });
  } catch (error) {
    next(error);
  }
});

export { registerTuv, updateTuv, deleteTuv, getTuvs, getTuv };
