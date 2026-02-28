import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllVehicles,
  getVehicle as getSingleVehicle,
  createVehicle,
  updateVehicle as patchVehicle,
  deleteVehicles,
  checkLicensePlateExists,
  bulkUpdateVehicles,
  bulkAssignClassesToVehicles,
  bulkAssignInstructorsToVehicles,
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

// @desc        Check if license plate is available
// route        GET api/v1/vehicles/check-plate?plate=XX&excludeId=YY
// @access      Private
const checkLicensePlateController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const plate = req.query.plate as string;
    const excludeId = req.query.excludeId as string | undefined;

    if (!plate) {
      res.status(400).json({ exists: false, available: true });
      return;
    }

    const exists = await checkLicensePlateExists(plate, excludeId);
    res.status(200).json({ exists, available: !exists });
  } catch (error) {
    next(error);
  }
});

// @desc        Bulk update vehicles
// route        PATCH api/v1/vehicles/bulk
// @access      Private
const bulkUpdateVehiclesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { ids, updates } = req.body;

    const result = await bulkUpdateVehicles(ids, updates, language);

    res.status(200).json({
      ...result,
      message: rm.general.operationCompleted(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Bulk assign classes to vehicles
// route        PATCH api/v1/vehicles/bulk/classes
// @access      Private
const bulkAssignClassesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { ids, class_ids, mode } = req.body;

    const result = await bulkAssignClassesToVehicles(ids, class_ids, mode, language);

    res.status(200).json({
      ...result,
      message: rm.general.operationCompleted(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Bulk assign instructors to vehicles
// route        PATCH api/v1/vehicles/bulk/instructors
// @access      Private
const bulkAssignInstructorsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { ids, instructor_ids, mode } = req.body;

    const result = await bulkAssignInstructorsToVehicles(ids, instructor_ids, mode, language);

    res.status(200).json({
      ...result,
      message: rm.general.operationCompleted(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerVehicle,
  checkVehicleAvailabilityController,
  checkLicensePlateController,
  bulkUpdateVehiclesController,
  bulkAssignClassesController,
  bulkAssignInstructorsController,
  updateVehicle,
  deleteVehicle,
  getVehicles,
  getVehicle,
  getVehicleAppointmentsController,
  getVehicleFormDependenciesController,
};
