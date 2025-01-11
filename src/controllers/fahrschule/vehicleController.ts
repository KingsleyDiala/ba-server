import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllVehicles,
  getVehicle as getSingleVehicle,
  createVehicle,
  updateVehicle as patchVehicle,
  deleteVehicles,
  checkVehicleExist,
  checkVehicleAvailabilityService,
} from "../../services/db/fahrschule/vehicles.js";
import { generateUniqueNumericalID } from "../../services/db/auxFunctions.js";

// Types
import { Vehicle } from "@prisma/client";

// @desc        Get vehicles
// route        GET api/v1/vehicles/
// @access      Private
// @ts-ignore
const getVehicles: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllVehicles();
  res.status(200).json(record);
});

// @desc        Get vehicle
// route        GET api/v1/vehicles/vehicle/id
// @access      Private
const getVehicle: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.params;

  if (!id) {
    res.status(400);
    throw new Error("ID is required to get record!");
  }

  const record = await checkVehicleExist({ id: id });

  if (record) {
    const record = await getSingleVehicle({ id: id });
    res.status(200).json(record[0]);
  } else {
    res.status(404).json({ message: "Record not found!" });
  }
});

// @desc        Register vehicles
// route        POST api/vehicles
// @access      Public
const registerVehicle: RequestHandler = asyncHandler(async (req, res) => {
  // Check if vehicle already exists
  const recordExist = await checkVehicleExist({ name: req.body.name });

  if (recordExist) {
    res.status(400);
    throw new Error("Vehicle already exists!");
  }

  // generate new id
  let vehicleID: string;
  let vehicleIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (vehicleIdExists) {
    vehicleID = generateUniqueNumericalID(5);
    vehicleIdExists = await checkVehicleExist({ id: vehicleID });
  }

  // Create new vehicle object to be saved in database
  const data: Vehicle = {
    ...req.body,
    id: vehicleID,
  };

  // Create vehicle with data
  const newVehicle = await createVehicle(data);

  res.status(201).json(newVehicle);
});

// @desc        UPDATE vehicles profile
// route        PATCH api/vehicles/vehicle
// @access      private
const updateVehicle: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkVehicleExist({ id: id });

  // Trow error if vehicle doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body };
  // Patch vehicle with new data
  const updatedRecord = await patchVehicle({ data: data, id: id });

  res.status(200).json(updatedRecord);
});

// @desc        Delete vehicles/destroy token. Vehicle/s id must be sent in array
// route        DELETE api/vehicles/vehicle
// @access      Public
const deleteVehicle: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing vehicle IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkVehicleExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteVehicles(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

const checkVehicleAvailabilityController: RequestHandler = asyncHandler(
  async (req, res, next) => {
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
  }
);

export {
  registerVehicle,
  checkVehicleAvailabilityController,
  updateVehicle,
  deleteVehicle,
  getVehicles,
  getVehicle,
};
