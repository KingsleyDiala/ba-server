import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getSingleTrainingDetailService,
  updateTrainingDetailsService,
  deleteTrainingDetailsService,
  getAllTrainingDetailsService,
  createTrainingDetailService,
} from "../../services/db/fahrschule/trainingDetail.js";

// @desc        Get training details
// route        GET api/v1/training_details/id
// @access      Private

const getTrainingDetailsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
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
  }
);

// @desc        Register training details
// route        POST api/training_details
// @access      Public
const registerTrainingDetailController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const payload = req.body;

      // Create training detail with data
      const record = await createTrainingDetailService(payload);

      res.status(201).json(record);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE training_details
// route        PATCH api/training_details/:id
// @access      private
const updateTrainingDetailController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const payload = req.body;

      // Patch training detail with new data
      const updatedRecord = await updateTrainingDetailsService({
        id: id,
        payload: payload,
      });

      res.status(200).json(updatedRecord);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Delete training details/destroy token. DrivingTrainingDetail/s id must be sent in array
// route        DELETE api/training_details
// @access      Public
const deleteTrainingDetailController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const idsArray: string[] = JSON.parse(req.body.ids);

      // Delete Record
      const deletedRecord = await deleteTrainingDetailsService(idsArray);

      res.status(200).json({
        deleted: deletedRecord,
        message:
          idsArray.length > 1
            ? "Records deleted successfully!"
            : "Record deleted successfully!",
      });
    } catch (error) {
      next(error);
    }
  }
);

export {
  registerTrainingDetailController,
  updateTrainingDetailController,
  deleteTrainingDetailController,
  getTrainingDetailsController,
};
