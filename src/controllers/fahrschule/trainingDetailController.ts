import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getSingleTrainingDetailService,
  updateTrainingDetailsService,
  deleteTrainingDetailsService,
  getAllTrainingDetailsService,
  createTrainingDetailService,
} from "@/services/db/fahrschule/trainingDetail.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BadRequestError } from "@/middleware/appError.js";

// @desc        Get training details
// route        GET api/v1/training_details/id
// @access      Private

const getTrainingDetailsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    // Get id from query
    const { id }: { id?: string } = req.params;

    if (id) {
      // Return single record
      const record = await getSingleTrainingDetailService(id);
      res.status(200).json(record);
    } else {
      // Return all records
      const records = await getAllTrainingDetailsService();
      res.status(200).json(records);
    }
  } catch (error) {
    next(error);
  }
});

// @desc        Register training details
// route        POST api/training_details
// @access      Public
const registerTrainingDetailController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const payload = req.body;

    // Create training detail with data
    const record = await createTrainingDetailService(payload);

    res.status(201).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE training_details
// route        PATCH api/training_details/:id
// @access      private
const updateTrainingDetailController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const payload = req.body;

    // Patch training detail with new data
    const updatedRecord = await updateTrainingDetailsService(id, payload);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete training details/destroy token. DrivingTrainingDetail/s id must be sent in array
// route        DELETE api/training_details
// @access      Public
const deleteTrainingDetailController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    let idsArray: string[];
    const rawIds = req.body.ids;

    if (Array.isArray(rawIds)) {
      idsArray = rawIds.map(String);
    } else if (typeof rawIds === "string") {
      try {
        idsArray = JSON.parse(rawIds);
      } catch {
        throw new BadRequestError("Invalid ids format - must be a valid JSON array");
      }
      if (!Array.isArray(idsArray)) {
        throw new BadRequestError("Invalid ids format - must be a valid JSON array");
      }
    } else {
      throw new BadRequestError("Invalid ids format - must be a valid JSON array");
    }

    // Delete Record
    const deletedRecord = await deleteTrainingDetailsService(idsArray);

    res.status(200).json({
      deleted: deletedRecord,
      message: idsArray.length > 1 ? rm.general.recordsDeleted() : rm.general.recordDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerTrainingDetailController,
  updateTrainingDetailController,
  deleteTrainingDetailController,
  getTrainingDetailsController,
};
