import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllInstructors,
  getInstructor as getSingleInstructor,
  createInstructor,
  updateInstructorService,
  deleteInstructors,
  getAvailableVehiclesService,
  getAvailabilityService,
  getInstructorAvailabilityDaysService,
  getInstructorAppointmentsService,
  assignStudentsToInstructorService,
  unassignStudentFromInstructorService,
  assignVehiclesToInstructorService,
  unassignVehicleFromInstructorService,
  getInstructorSuccessRateService,
} from "@/services/db/fahrschule/instructors.js";
import { UploadedFile } from "express-fileupload";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BadRequestError } from "@/middleware/appError.js";

// @desc        Get instructors
// route        GET api/v1/instructors/
// @access      Private
const getInstructors: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const record = await getAllInstructors();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get instructor
// route        GET api/v1/instructors/instructor/id
// @access      Private
const getInstructor: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.params;
    const record = await getSingleInstructor({ id: id });
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register instructors
// route        POST api/instructors
// @access      Public
const registerInstructor: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const new_image = req.files?.new_image as UploadedFile | undefined;
    const language = getLanguageFromReq(req);
    const payload = { ...req.body, ...(new_image && { new_image }), language };
    const instructor = await createInstructor(payload);
    res.status(201).json(instructor);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE instructors profile
// route        PATCH api/instructors/instructor
// @access      private
const updateInstructor: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const new_image = req.files?.new_image as UploadedFile | undefined;
    const { new_image: _bodyImage, ...bodyWithoutImage } = req.body;
    const payload = { ...bodyWithoutImage, ...(new_image && { new_image }) };
    const { id } = req.params;
    const updatedRecord = await updateInstructorService(id, payload);
    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete instructors/destroy token. DrivingInstructor/s id must be sent in array
// route        DELETE api/instructors
// @access      Public
const deleteInstructor: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    let idsArray: string[];
    const rawIds = req.body.ids;

    if (Array.isArray(rawIds)) {
      // Already an array (e.g. from JSON body)
      idsArray = rawIds.map(String);
    } else if (typeof rawIds === "string") {
      // Stringified JSON array (e.g. from form-data)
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
    const deletedRecord = await deleteInstructors(idsArray, language);

    res.status(200).json({
      deleted: deletedRecord,
      message: idsArray.length > 1 ? rm.general.recordsDeleted() : rm.general.recordDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get available vehicles
// route        GET api/v1/vehicles/vehicle/id
// @access      Private
const getAvailableVehicleController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    // Start and end are of DateTime ISO type
    const queries: { start: string; end: string } = req.query as any;
    const { id }: { id?: string } = req.params;

    const vehicles = await getAvailableVehiclesService({
      instructor_id: id,
      start_date: queries.start,
      end_date: queries.end,
    });

    res.status(200).json(vehicles);
  } catch (error) {
    next(error);
  }
});

// @desc        Get available times
// route        GET api/v1/instructors/availability/times
// @access      Private
const getAvailabilityController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    // Date is of DateTime ISO type
    const queries: { date: string } = req.query as any;
    const { id }: { id?: string } = req.params;

    const vehicles = await getAvailabilityService({
      instructor_id: id,
      date: queries.date,
    });

    res.status(200).json(vehicles);
  } catch (error) {
    next(error);
  }
});

// @desc        Get instructor availability days
// route        GET api/v1/instructors/availability/days
// @access      Private
const getInstructorAvailabilityDaysController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id }: { id?: string } = req.params;

      const availabilityDays = await getInstructorAvailabilityDaysService(id);

      res.status(200).json(availabilityDays);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get instructor availability days
// route        GET api/v1/instructors/appointments
// @access      Private
const getInstructorAppointmentsController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.params;

    const appointments = await getInstructorAppointmentsService(id, req.query);

    res.status(200).json(appointments);
  } catch (error) {
    next(error);
  }
});

// @desc        Assign students to instructor
// route        POST api/v1/instructors/:id/assign-students
// @access      Private
const assignStudentsToInstructorController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id } = req.params;
      const { student_ids } = req.body;

      if (!student_ids || !Array.isArray(student_ids) || student_ids.length === 0) {
        throw new BadRequestError(rm.error.general("validation.student_ids_required"));
      }

      const result = await assignStudentsToInstructorService(id, student_ids);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Unassign student from instructor
// route        DELETE api/v1/instructors/:id/unassign-student/:studentId
// @access      Private
const unassignStudentFromInstructorController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id, studentId } = req.params;

      if (!studentId) {
        throw new BadRequestError(rm.error.general("validation.student_id_required"));
      }

      const result = await unassignStudentFromInstructorService(id, studentId);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Assign vehicles to instructor
// route        POST api/v1/instructors/:id/assign-vehicles
// @access      Private
const assignVehiclesToInstructorController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id } = req.params;
      const { vehicle_ids } = req.body;

      if (!vehicle_ids || !Array.isArray(vehicle_ids) || vehicle_ids.length === 0) {
        throw new BadRequestError(rm.error.general("validation.vehicle_ids_required"));
      }

      const result = await assignVehiclesToInstructorService(id, vehicle_ids);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Unassign vehicle from instructor
// route        DELETE api/v1/instructors/:id/unassign-vehicle/:vehicleId
// @access      Private
const unassignVehicleFromInstructorController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { id, vehicleId } = req.params;

      if (!vehicleId) {
        throw new BadRequestError(rm.error.general("validation.vehicle_id_required"));
      }

      const result = await unassignVehicleFromInstructorService(id, vehicleId);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get instructor success rate
// route        GET api/v1/fahrschule/instructors/:id/success-rate
// @access      Private
const getInstructorSuccessRateController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await getInstructorSuccessRateService(id);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

export {
  getAvailableVehicleController,
  getInstructorAvailabilityDaysController,
  registerInstructor,
  updateInstructor,
  deleteInstructor,
  getInstructors,
  getInstructor,
  getAvailabilityController,
  getInstructorAppointmentsController,
  assignStudentsToInstructorController,
  unassignStudentFromInstructorController,
  assignVehiclesToInstructorController,
  unassignVehicleFromInstructorController,
  getInstructorSuccessRateController,
};
