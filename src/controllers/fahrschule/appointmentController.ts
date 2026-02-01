import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTrainingAppointments,
  getTrainingAppointment,
  createTestAppointment,
  deleteTrainingAppointments,
  createDriveAppointment,
  updateTestAppointment,
  updateDriveAppointment,
  TrainingAppointmentBody,
  startLesson,
  completeLesson,
  markNoShow,
  cancelAppointment,
} from "@/services/db/fahrschule/trainingAppointment.js";
import { DrivingAppointmentTypes, TrainingTestType } from "@/services/Types/index.js";
import { TrainingAppointmentStatus } from "@prisma/client";
import { uploadWithCleanup, robustDeleteFile } from "@/services/files/robustFileOps.js";
import { UploadedFile } from "express-fileupload";
import { env } from "@/config/env.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get appointments
// route        GET api/v1/test_plans
// @access      Private
const getAppointments: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const record = await getAllTrainingAppointments();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get appointment
// route        GET api/v1/test_plans/test_plan/id
// @access      Private
const getAppointment: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.params;
    const appointmentId = id;
    const record = await getTrainingAppointment(appointmentId);
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        create appointment
// route        POST api/test_plan
// @access      Public
export interface ITrainingAppointment {
  type: DrivingAppointmentTypes | TrainingTestType; // Appointment type (e.g., DrivingAppointmentType enum)
  start: string; // Date in ISO format
  end: string; // Date in ISO format
  status?: TrainingAppointmentStatus; // Status of the appointment, defaulting to "ausstehend" ("pending")
  price?: number; // Optional: Price in decimal format
  test_info?: string; // Optional: Related test info ID (if any)
  instructor?: string; // Optional: Instructor ID
  student: string; // Required: Student ID
  notes?: string; // Optional: Notes about the appointment
  payments?: string[];
  vehicle?: string;
  class: string;
}

const createTestAppointmentController: RequestHandler<{}, {}, TrainingAppointmentBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const payload = req.body;
      const result = await createTestAppointment(payload, language);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

// @desc        create appointment
// route        POST api/test_plan
// @access      Public
export interface IRegisterDriveAppointment {
  product_id: string; // Type is an id of the price list product eg. Autobahnfahrt, etc.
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

const createDriveAppointmentController: RequestHandler<{}, {}, IRegisterDriveAppointment> =
  asyncHandler(async (req, res, next) => {
    try {
      const payload = req.body;
      const language = getLanguageFromReq(req);

      // Create appointment
      const appointment = await createDriveAppointment(payload, language);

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
> = asyncHandler(async (req, res, next) => {
  try {
    const payload = req.body;
    const id = req.params.id;
    const updatedAppointment = await updateTestAppointment(id, payload);
    // Send a success response with the transaction result
    res.status(200).json(updatedAppointment);
  } catch (error) {
    // Send the error message in the response
    next(error);
  }
});

// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteAppointmentController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const idsArray: string[] = req.body.ids;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Delete Record
    await deleteTrainingAppointments(idsArray);

    res.status(200).json({
      deleted: idsArray,
      message: idsArray.length > 1 ? rm.appointment.deletedMultiple() : rm.appointment.deleted(),
    });
  } catch (error) {
    next(error);
  }
});

// Extend the payload type to allow signatureId
interface UpdateDriveAppointmentPayload extends Partial<IRegisterDriveAppointment> {
  signatureId?: string;
  /** Stripe payment intent ID for Tap-to-Pay payment reconciliation */
  payment_intent_id?: string;
}

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateDriveAppointmentController: RequestHandler<
  { id: string },
  {},
  UpdateDriveAppointmentPayload & { signature?: any; bucket?: string }
> = asyncHandler(async (req, res, next) => {
  const id = req.params.id;
  const language = getLanguageFromReq(req);
  let signature: UploadedFile | undefined;
  if (req.files && req.files.signature) {
    signature = Array.isArray(req.files.signature) ? req.files.signature[0] : req.files.signature;
  }
  let signatureId: string | undefined;
  let payload: UpdateDriveAppointmentPayload = { ...req.body };
  try {
    if (signature) {
      // Always use the private bucket for signatures
      const privateBucket = env.AWS_S3_PRIVATE_BUCKET_NAME;
      signatureId = await uploadWithCleanup(
        signature,
        privateBucket ? { bucket: privateBucket } : undefined
      );
      payload = { ...payload, signatureId };
    }
    // Now perform the DB update
    const updatedAppointment = await updateDriveAppointment(id, payload, language);
    if (updatedAppointment.isOverlapping) {
      res.status(409).json(updatedAppointment.data);
    } else {
      res.status(200).json(updatedAppointment.data);
    }
  } catch (error) {
    // If upload succeeded but DB update failed, clean up the uploaded file
    if (signatureId) {
      try {
        await robustDeleteFile(signatureId);
      } catch (cleanupErr) {
        // Optionally log cleanup error
        console.error("Error during cleanup of uploaded signature file:", cleanupErr);
      }
    }
    next(error);
  }
});

// =============================================================================
// Appointment Action Controllers (Start, Complete, No-Show, Cancel)
// =============================================================================

/**
 * @desc    Start a driving lesson
 * @route   PATCH /api/v1/appointments/:id/start
 * @access  Private (Instructor only)
 */
const startLessonController: RequestHandler<{ id: string }> = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      // Get instructor ID from authenticated user
      const instructorId = (req as any).instructor?.id;
      if (!instructorId) {
        res.status(403).json({ message: rm.error.auth.accessDenied() });
        return;
      }

      const result = await startLesson(id, instructorId, language);
      res.status(200).json({
        message: result.message,
        data: result.appointment,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Complete a driving lesson
 * @route   PATCH /api/v1/appointments/:id/complete
 * @access  Private (Instructor only)
 */
const completeLessonController: RequestHandler<
  { id: string },
  {},
  { notes?: string; payment_intent_id?: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const { notes, payment_intent_id } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get instructor ID from authenticated user
    const instructorId = (req as any).instructor?.id;
    if (!instructorId) {
      res.status(403).json({ message: rm.error.auth.accessDenied() });
      return;
    }

    const result = await completeLesson(id, instructorId, notes, language, payment_intent_id);
    res.status(200).json({
      message: result.message,
      data: result.appointment,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Mark student as no-show
 * @route   PATCH /api/v1/appointments/:id/no-show
 * @access  Private (Instructor only)
 */
const markNoShowController: RequestHandler<{ id: string }, {}, { notes?: string }> = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { notes } = req.body;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      // Get instructor ID from authenticated user
      const instructorId = (req as any).instructor?.id;
      if (!instructorId) {
        res.status(403).json({ message: rm.error.auth.accessDenied() });
        return;
      }

      const result = await markNoShow(id, instructorId, notes, language);
      res.status(200).json({
        message: result.message,
        data: result.appointment,
        feeApplied: result.feeApplied,
        feePercent: result.feePercent,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Cancel an appointment (by instructor)
 * @route   DELETE /api/v1/appointments/:id/cancel
 * @access  Private (Instructor only)
 */
const cancelAppointmentByInstructorController: RequestHandler<
  { id: string },
  {},
  { reason?: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get user ID from authenticated user
    const userId = (req as any).account?.id;
    if (!userId) {
      res.status(403).json({ message: rm.error.auth.authenticationRequired() });
      return;
    }

    const result = await cancelAppointment(id, userId, "INSTRUCTOR", reason, language);
    res.status(200).json({
      message: result.message,
      data: result.appointment,
      isLateCancellation: result.isLateCancellation,
      feePercent: result.feePercent,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @desc    Cancel an appointment (by student)
 * @route   DELETE /api/v1/student/appointments/:id/cancel
 * @access  Private (Student only)
 */
const cancelAppointmentByStudentController: RequestHandler<
  { id: string },
  {},
  { reason?: string }
> = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get user ID from authenticated user
    const userId = (req as any).account?.id;
    if (!userId) {
      res.status(403).json({ message: rm.error.auth.authenticationRequired() });
      return;
    }

    const result = await cancelAppointment(id, userId, "STUDENT", reason, language);
    res.status(200).json({
      message: result.message,
      data: result.appointment,
      isLateCancellation: result.isLateCancellation,
      feePercent: result.feePercent,
    });
  } catch (error) {
    next(error);
  }
});

export {
  createTestAppointmentController,
  updateTestAppointmentController,
  deleteAppointmentController,
  getAppointments,
  createDriveAppointmentController,
  getAppointment,
  updateDriveAppointmentController,
  // Appointment action controllers
  startLessonController,
  completeLessonController,
  markNoShowController,
  cancelAppointmentByInstructorController,
  cancelAppointmentByStudentController,
};
