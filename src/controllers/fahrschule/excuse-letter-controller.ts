import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  generateExcuseLetterPDF,
  generateExcuseLetterPreview,
  sendExcuseLetterEmail,
  getStudentAppointmentsForExcuseLetter,
} from "@/services/db/fahrschule/excuse-letter-service.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateError, translateSuccess } from "@/utils/translate.js";
import { BadRequestError } from "@/middleware/appError.js";

/**
 * @desc    Generate excuse letter PDF for a student's appointment
 * @route   POST /api/v1/fahrschule/students/:studentId/excuse-letter
 * @access  Private (requires admin/staff access)
 */
export const generateExcuseLetterController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { appointmentType, appointmentId, recipient, branchId } = req.body;

      // Validate required fields
      if (!appointmentType || !appointmentId) {
        throw new BadRequestError(
          translateError("validation.fields_required", language, {
            fields: "appointmentType, appointmentId",
          })
        );
      }

      if (!branchId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "branchId" })
        );
      }

      // Validate appointment type
      if (appointmentType !== "training_appointment" && appointmentType !== "lesson") {
        throw new BadRequestError(
          translateError("excuseLetter.invalid_appointment_type", language)
        );
      }

      // Generate PDF
      const { buffer, filename } = await generateExcuseLetterPDF({
        studentId,
        appointmentType,
        appointmentId,
        recipient,
        branchId,
      });

      // Set response headers for PDF download
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Length", buffer.length);
      res.setHeader("Content-Transfer-Encoding", "binary");

      res.send(buffer);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get available appointments for a student to generate excuse letters
 * @route   GET /api/v1/fahrschule/students/:studentId/excuse-letter/appointments
 * @access  Private (requires admin/staff access)
 */
export const getStudentAppointmentsController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { branchId } = req.query;

      if (!branchId || typeof branchId !== "string") {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "branchId" })
        );
      }

      const appointments = await getStudentAppointmentsForExcuseLetter(studentId, branchId);

      res.status(200).json({
        success: true,
        data: appointments,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Generate excuse letter PDF preview (returns base64)
 * @route   POST /api/v1/fahrschule/students/:studentId/excuse-letter/preview
 * @access  Private (requires admin/staff access)
 */
export const previewExcuseLetterController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { appointmentType, appointmentId, recipient, branchId } = req.body;

      // Validate required fields
      if (!appointmentType || !appointmentId) {
        throw new BadRequestError(
          translateError("validation.fields_required", language, {
            fields: "appointmentType, appointmentId",
          })
        );
      }

      if (!branchId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "branchId" })
        );
      }

      // Validate appointment type
      if (appointmentType !== "training_appointment" && appointmentType !== "lesson") {
        throw new BadRequestError(
          translateError("excuseLetter.invalid_appointment_type", language)
        );
      }

      // Generate preview (base64)
      const result = await generateExcuseLetterPreview({
        studentId,
        appointmentType,
        appointmentId,
        recipient,
        branchId,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Send excuse letter via email
 * @route   POST /api/v1/fahrschule/students/:studentId/excuse-letter/send
 * @access  Private (requires admin/staff access)
 */
export const sendExcuseLetterController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const { studentId } = req.params;
    const { appointmentType, appointmentId, recipient, branchId, recipientEmail } = req.body;

    // Validate required fields
    if (!appointmentType || !appointmentId) {
      throw new BadRequestError(
        translateError("validation.fields_required", language, {
          fields: "appointmentType, appointmentId",
        })
      );
    }

    if (!branchId) {
      throw new BadRequestError(
        translateError("validation.field_required", language, { field: "branchId" })
      );
    }

    if (!recipientEmail) {
      throw new BadRequestError(
        translateError("validation.field_required", language, { field: "recipientEmail" })
      );
    }

    // Validate appointment type
    if (appointmentType !== "training_appointment" && appointmentType !== "lesson") {
      throw new BadRequestError(translateError("excuseLetter.invalid_appointment_type", language));
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recipientEmail)) {
      throw new BadRequestError(translateError("validation.invalid_email", language));
    }

    // Send email
    const result = await sendExcuseLetterEmail({
      studentId,
      appointmentType,
      appointmentId,
      recipient,
      branchId,
      recipientEmail,
    });

    if (!result.success) {
      throw new BadRequestError(
        translateError("excuseLetter.email_send_failed", language, { error: result.error || "" })
      );
    }

    res.status(200).json({
      success: true,
      message: translateSuccess("excuseLetter.email_sent", language),
      data: {
        messageId: result.messageId,
      },
    });
  } catch (error) {
    next(error);
  }
});
