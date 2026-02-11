import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllVehicles,
  getVehicle as getSingleVehicle,
  createVehicle,
  updateVehicle as patchVehicle,
  deleteVehicles,
  checkVehicleAvailabilityService,
  getVehicleAppointmentsService,
  getVehicleFormDependencies,
} from "@/services/db/fahrschule/vehicles.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get vehicles
// route        GET api/v1/vehicles/
// @access      Private
// @ts-ignore
const getVehicles: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllVehicles();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get vehicle
// route        GET api/v1/vehicles/vehicle/id
// @access      Private
const getVehicle: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.params;
    const record = await getSingleVehicle({ id: id });
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register vehicles
// route        POST api/vehicles
// @access      Public
const registerVehicle: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    // Create vehicle with data
    const newVehicle = await createVehicle(req.body);

    res.status(201).json(newVehicle);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE vehicles profile
// route        PATCH api/vehicles/vehicle
// @access      private
const updateVehicle: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id, ...data } = req.body;

    // Patch vehicle with new data
    const updatedRecord = await patchVehicle({ data: data, id: id });

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete vehicles/destroy token. Vehicle/s id must be sent in array
// route        DELETE api/vehicles/vehicle
// @access      Public
const deleteVehicle: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idArray = req.body.id;

    // Delete Record
    const deletedRecord = await deleteVehicles(idArray, language);

    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.recordsDeleted(),
      records: idArray,
    });
  } catch (error) {
    next(error);
  }
});

const checkVehicleAvailabilityController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const id: string = req.params?.id;
    const queries: { start: string; end: string } = req.query as any;

    const availability = await checkVehicleAvailabilityService({
      vehicle_id: id,
      start_date: queries.start,
      end_date: queries.end,
    });

    res.status(200).json({ isAvailable: availability });
  } catch (error) {
    next(error);
  }
});

// @desc        Get vehicle appointments days
// route        GET api/v1/vehicles/id/appointments
// @access      Private
const getVehicleAppointmentsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.params;

    const appointments = await getVehicleAppointmentsService(id, req.query);

    res.status(200).json(appointments);
  } catch (error) {
    next(error);
  }
});

// @desc        Get vehicle form dependencies (instructors, classes)
// route        GET api/v1/vehicles/form-dependencies
// @access      Private (requires CREATE_VEHICLES or UPDATE_VEHICLES permission)
const getVehicleFormDependenciesController: RequestHandler = asyncHandler(
  async (_req, res, next) => {
    try {
      const dependencies = await getVehicleFormDependencies();
      res.status(200).json(dependencies);
    } catch (error) {
      next(error);
    }
  }
);

export {
  registerVehicle,
  checkVehicleAvailabilityController,
  updateVehicle,
  deleteVehicle,
  getVehicles,
  getVehicle,
  getVehicleAppointmentsController,
  getVehicleFormDependenciesController,
};
