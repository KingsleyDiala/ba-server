import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTrainingAppointments,
  getTrainingAppointment,
  createTrainingAppointment,
  updateTrainingAppointment,
  checkTrainingAppointmentExist,
  deleteTrainingAppointments,
} from "../../services/db/fahrschule/trainingAppointment.js";
import { PrismaClient } from "@prisma/client";
import {
  DrivingAppointmentTypes,
  DrivingTestPlanStatus,
  TrainingTestAppointmentStatus,
} from "../../services/Types/index.js";
import { checkTestPlanExist } from "../../services/db/fahrschule/testPlanner.js";
import { checkInstructorExist } from "../../services/db/fahrschule/instructors.js";
import { checkVehicleExist } from "../../services/db/fahrschule/vehicles.js";
import { checkStudentExist } from "../../services/db/fahrschule/students.js";
import { messages } from "../../config/messages.js";
import addMinutesToTime from "../../utils/addMinutesToTime.js";

const prisma = new PrismaClient();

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
  type: DrivingAppointmentTypes; // Appointment type (e.g., DrivingAppointmentType enum)
  date: string; // Date in date format
  minutes?: string; // Optional: Duration in minutes as a string
  status?: TrainingTestAppointmentStatus; // Status of the appointment, defaulting to "ausstehend" ("pending")
  price?: number; // Optional: Price in decimal format
  test_info?: string; // Optional: Related test info ID (if any)
  instructor?: string; // Optional: Instructor ID
  vehicle?: string; // Optional: Vehicle ID
  student: string; // Required: Student ID
  notes?: string; // Optional: Notes about the appointment
  start_time: string;
  end_time: string;
  payments?: string[];
  class: string;
}

const registerAppointment: RequestHandler<{}, {}, ITrainingAppointment> =
  asyncHandler(async (req, res) => {
    const result = await prisma.$transaction(async (prisma) => {
      const payload = req.body;

      // Check if test plan has valid id
      if (payload.test_info && !checkTestPlanExist(payload.test_info)) {
        throw new Error("Invalid test ID! No test with that ID exists.");
      }
      // validate instructor
      if (
        payload.instructor &&
        !checkInstructorExist({ id: payload.instructor })
      ) {
        throw new Error(
          "Invalid instructor ID! No instructor with that ID exists."
        );
      }
      // Validate vehicle
      if (payload.vehicle && !checkVehicleExist({ id: payload.vehicle })) {
        throw new Error("Invalid vehicle ID! No vehicle with that ID exists.");
      }
      // Validate student
      if (!checkStudentExist({ id: payload.student })) {
        throw new Error(
          "Invalid instructor ID! No instructor with that ID exists."
        );
      }

      // Fetch test plan to be booked
      const testPlan = await prisma.testPlanner.findUnique({
        where: { id: payload.test_info },
        select: {
          students: true,
          seats_available: true,
          seats_booked: true,
          class_id: true,
        },
      });

      // Check that appointment has not been booked and that there is open seat.
      if (
        payload.type.toLocaleLowerCase() ===
          DrivingAppointmentTypes.practical.toLocaleLowerCase() ||
        payload.type.toLocaleLowerCase() ===
          DrivingAppointmentTypes.theory.toLocaleLowerCase()
      ) {
        // Check for open seat
        if (
          testPlan.seats_booked >= testPlan.seats_available ||
          testPlan.students.length >= testPlan.seats_available
        ) {
          res.status(409).json({ msg: messages.fullyBooked });
          throw new Error(messages.alreadyBooked);
        }
        const studentExists = testPlan.students.some(
          (s) => s.id === payload.student
        );

        if (studentExists) {
          res.status(409).json({ msg: messages.alreadyBooked });
          throw new Error(messages.alreadyBooked);
        }
      }
      // Set default end time if end time not provided. 45 mins
      const additionalData =
        payload.type === DrivingAppointmentTypes.practical ||
        (payload.type === DrivingAppointmentTypes.theory && !payload.end_time)
          ? { end_time: addMinutesToTime(payload.start_time, 45) }
          : {};

      const data: ITrainingAppointment = {
        ...payload,
        ...additionalData,
        status: payload.status ?? TrainingTestAppointmentStatus.Pending,
        class: testPlan.class_id,
      };

      // Create plan with data
      const appointment = await createTrainingAppointment(data);

      // Update test plan with latest changes
      await prisma.testPlanner.update({
        where: { id: payload.test_info },
        data: {
          students: { connect: { id: appointment.student.id } },
          seats_booked: { increment: 1 },
        },
        select: { _count: true },
      });

      return appointment;
    });

    res.status(201).json(result);
  });

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateAppointment: RequestHandler<
  { id: string },
  {},
  Partial<ITrainingAppointment>
> = asyncHandler(async (req, res) => {
  try {
    const result = await prisma.$transaction(async (prisma) => {
      const payload = req.body;
      const { id } = req.params;

      // Check if the test plan exists
      const recordExist = await checkTrainingAppointmentExist(Number(id));
      if (!recordExist) {
        res
          .status(404)
          .json({ msg: messages.recordToUpdateNotFound(Number(id)) });
      }

      const appointment = await prisma.trainingAppointment.findUnique({
        where: { id: Number(id) },
      });

      // Update the plan
      if (!payload.test_info) {
        const cancelledAppointment = await prisma.trainingAppointment.update({
          where: { id: Number(id) },
          data: {
            test_info: { disconnect: true },
            status: DrivingTestPlanStatus.Cancelled,
          },
        });
        await prisma.testPlanner.update({
          where: { id: cancelledAppointment.test_info_id },
          data: { seats_booked: { decrement: 1 } }, // Decrease the seats booked
        });
      } else {
        await updateTrainingAppointment(Number(id), payload);
      }

      // Return the appointment as the result of the transaction
      return appointment;
    });

    // Send a success response with the transaction result
    res.status(200).json(result);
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

export {
  registerAppointment,
  updateAppointment,
  deleteAppointment,
  getAppointments,
  getAppointment,
};
