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
} from "../../services/db/fahrschule/instructors.js";
import { UploadedFile } from "express-fileupload";

// @desc        Get instructors
// route        GET api/v1/instructors/
// @access      Private
// @ts-ignore
const getInstructors: RequestHandler = asyncHandler(async (req, res, next) => {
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
const registerInstructor: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const new_image = req.files?.new_image as UploadedFile | undefined;
      const payload = { ...req.body, ...(new_image && { new_image }) };
      const instructor = await createInstructor(payload);
      res.status(201).json(instructor);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE instructors profile
// route        PATCH api/instructors/instructor
// @access      private
const updateInstructor: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const new_image = req.files?.new_image as UploadedFile | undefined;
      const payload = { ...req.body, ...(new_image && { new_image }) };
      const { id } = req.params;
      const updatedRecord = await updateInstructorService(id, payload);
      res.status(200).json(updatedRecord);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Delete instructors/destroy token. DrivingInstructor/s id must be sent in array
// route        DELETE api/instructors
// @access      Public
const deleteInstructor: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const idsArray: string[] = JSON.parse(req.body.ids);

      // Delete Record
      const deletedRecord = await deleteInstructors(idsArray);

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

// @desc        Get available vehicles
// route        GET api/v1/vehicles/vehicle/id
// @access      Private
const getAvailableVehicleController: RequestHandler = asyncHandler(
  async (req, res, next) => {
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
  }
);

// @desc        Get available times
// route        GET api/v1/instructors/availability/times
// @access      Private
const getAvailabilityController: RequestHandler = asyncHandler(
  async (req, res, next) => {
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
  }
);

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
const getInstructorAppointmentsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const { id }: { id?: string } = req.params;

      const appointments = await getInstructorAppointmentsService(
        id,
        req.query
      );

      res.status(200).json(appointments);
    } catch (error) {
      next(error);
    }
  }
);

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
};
