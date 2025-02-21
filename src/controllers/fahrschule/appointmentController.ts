import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTrainingAppointments,
  getTrainingAppointment,
  createTestAppointment,
  checkTrainingAppointmentExist,
  deleteTrainingAppointments,
  createDriveAppointment,
  updateTestAppointment,
  updateDriveAppointment,
} from "../../services/db/fahrschule/trainingAppointment.js";
import {
  DrivingAppointmentTypes,
  TrainingTestAppointmentStatus,
  TrainingTestType,
} from "../../services/Types/index.js";
import { messages } from "../../config/messages.js";

// @desc        Get appointments
// route        GET api/v1/test_plans
// @access      Private
const getAppointments: RequestHandler = asyncHandler(async (_, res) => {
  const record = await getAllTrainingAppointments();
  res.status(200).json(record);
});

// @desc        Get appointment
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getAppointment: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string } = req.params;
  const appointmentId = Number(id);

  const plan = await checkTrainingAppointmentExist(appointmentId);

  if (plan) {
    const record = await getTrainingAppointment(appointmentId);
    res.status(200).json(record[0]);
  } else {
    res.status(404).json({ msg: messages.notFound });
  }
});

// @desc        create appointment
// route        POST api/test_plan
// @access      Public
export interface ITrainingAppointment {
  type: DrivingAppointmentTypes | TrainingTestType; // Appointment type (e.g., DrivingAppointmentType enum)
  start: string; // Date in ISO format
  end: string; // Date in ISO format
  status?: TrainingTestAppointmentStatus; // Status of the appointment, defaulting to "ausstehend" ("pending")
  price?: number; // Optional: Price in decimal format
  test_info?: string; // Optional: Related test info ID (if any)
  instructor?: string; // Optional: Instructor ID
  student: string; // Required: Student ID
  notes?: string; // Optional: Notes about the appointment
  payments?: string[];
  vehicle?: string;
  class: string;
}

const createTestAppointmentController: RequestHandler<
  {},
  {},
  ITrainingAppointment
> = asyncHandler(async (req, res, next) => {
  try {
    const payload = req.body;
    const result = await createTestAppointment(payload);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

// @desc        create appointment
// route        POST api/test_plan
// @access      Public
export interface IRegisterDriveAppointment {
  type: DrivingAppointmentTypes; // Appointment type (e.g., DrivingAppointmentType enum)
  start: string; // Date in ISO format
  end: string; // Date in ISO format
  price?: number; // Optional: Price in decimal format
  instructor: string; // Optional: Instructor ID
  vehicle: string; // Optional: Vehicle ID
  student: string; // Required: Student ID
  notes?: string; // Optional: Notes about the appointment
  payments?: string[];
  class: string;
  units: number;
  email_invoice: boolean;
}

const createDriveAppointmentController: RequestHandler<
  {},
  {},
  IRegisterDriveAppointment
> = asyncHandler(async (req, res, next) => {
  try {
    const payload = req.body;
    // Create appointment
    const appointment = await createDriveAppointment(payload);

    if (appointment.isOverlapping) {
      res.status(409).json(appointment.data);
    } else {
      res.status(201).json(appointment.data);
    }
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateTestAppointmentController: RequestHandler<
  { id: string },
  {},
  Partial<ITrainingAppointment>
> = asyncHandler(async (req, res) => {
  try {
    const payload = req.body;
    const id = Number(req.params.id);
    const updatedAppointment = await updateTestAppointment(id, payload);
    // Send a success response with the transaction result
    res.status(200).json(updatedAppointment);
  } catch (error) {
    // Send the error message in the response
    res.status(400).json({ message: error.message });
  }
});

// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteAppointment: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray: number[] = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
    res.status(400).json({ msg: messages.invalidId });
  }

  for (const id of idsArray) {
    const recordExist = await checkTrainingAppointmentExist(id);

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404).json({ msg: messages.recordToUpdateNotFound(id) });
    }
  }
  // Delete Record
  const deletedRecord = await deleteTrainingAppointments(idsArray);

  res.status(200).json({
    deleted: deletedRecord,
    message:
      idsArray.length > 1
        ? messages.deleted({ isMultiple: true })
        : messages.deleted(),
  });
});

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateDriveAppointmentController: RequestHandler<
  { id: string },
  {},
  Partial<IRegisterDriveAppointment>
> = asyncHandler(async (req, res, next) => {
  try {
    const payload = req.body;
    const id = Number(req.params.id);

    const updatedAppointment = await updateDriveAppointment(id, payload);

    // Send a success response with appropriate status code and response
    if (updatedAppointment.isOverlapping) {
      res.status(409).json(updatedAppointment.data);
    } else {
      res.status(200).json(updatedAppointment.data);
    }
  } catch (error) {
    next(error);
  }
});

export {
  createTestAppointmentController,
  updateTestAppointmentController,
  deleteAppointment,
  getAppointments,
  createDriveAppointmentController,
  getAppointment,
  updateDriveAppointmentController,
};
