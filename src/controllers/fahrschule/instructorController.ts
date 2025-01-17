import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllInstructors,
  getInstructor as getSingleInstructor,
  createInstructor,
  updateInstructor as patchInstructor,
  deleteInstructors,
  checkInstructorExist,
  getAvailableVehiclesService,
  getAvailabilityService,
  getInstructorAvailabilityDaysService,
} from "../../services/db/fahrschule/instructors.js";
import {
  generateUniqueNumericalID,
  getFormattedDate,
} from "../../services/db/auxFunctions.js";

// Types
import { DrivingInstructor } from "@prisma/client";

// @desc        Get instructors
// route        GET api/v1/instructors/
// @access      Private
// @ts-ignore
const getInstructors: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllInstructors();
  res.status(200).json(record);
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
const registerInstructor: RequestHandler = asyncHandler(async (req, res) => {
  const { email } = req.body;

  // check that user doesn't exist in database
  if (await checkInstructorExist({ email: email })) {
    res.status(409).json({ message: "email" });
    throw new Error(
      "An instructor with that email already exists in Database."
    );
  }

  // generate new id
  let userID: string;
  let userExist: boolean = true;

  // Generate new id if id already assigned to a user.
  while (userExist) {
    userID = generateUniqueNumericalID(10);
    userExist = await checkInstructorExist({ id: userID });
  }

  const data: DrivingInstructor & { classes: string[]; vehicles: string[] } = {
    ...req.body,
    id: userID,
    gender: req.body.salutation === "Herr" || "Mr." ? "Männlich" : "Weiblich",
    birthday: getFormattedDate(req.body.birthday),
    status: "Aktiv",
  };

  // Create instructor with data
  const instructor = await createInstructor(data);

  // Save the names of the selected classes
  const update = {
    training_classes: instructor.classes.map((x) => x.name),
    id: instructor.id,
  };

  const updatedInstructor = await patchInstructor(update);

  res.status(201).json(updatedInstructor);
});

// @desc        UPDATE instructors profile
// route        PATCH api/instructors/instructor
// @access      private
const updateInstructor: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkInstructorExist({ id: id });

  // Trow error if instructor doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = {
    ...req.body,
    ...{
      ...(req.body.salutation && {
        gender:
          req.body.salutation === "Herr" || "Mr." ? "Männlich" : "Weiblich",
      }),
    },
    ...{
      ...(req.body.birthday && {
        birthday: getFormattedDate(req.body.birthday),
      }),
    },
  };
  // Patch instructor with new data
  const updatedRecord = await patchInstructor(data);

  const update = {
    training_classes: updatedRecord.classes?.map((x) => x.name),
    id: updatedRecord.id,
  };

  const updatedInstructor = await patchInstructor(update);

  res.status(200).json(updatedInstructor);
});

// @desc        Delete instructors/destroy token. DrivingInstructor/s id must be sent in array
// route        DELETE api/instructors
// @access      Public
const deleteInstructor: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray: string[] = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing instructor IDs.");
  }

  for (const id of idsArray) {
    const recordExist = await checkInstructorExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deleteInstructors(idsArray);

  res.status(200).json({
    deleted: deletedRecord,
    message:
      idsArray.length > 1
        ? "Records deleted successfully!"
        : "Record deleted successfully!",
  });
});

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

export {
  getAvailableVehicleController,
  getInstructorAvailabilityDaysController,
  registerInstructor,
  updateInstructor,
  deleteInstructor,
  getInstructors,
  getInstructor,
  getAvailabilityController,
};
