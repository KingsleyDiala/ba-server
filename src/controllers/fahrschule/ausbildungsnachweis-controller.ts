import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  generateAusbildungsnachweisPDF,
  generateAusbildungsnachweisPreview,
  sendAusbildungsnachweisEmail,
  getStudentTrainingData,
  getStudentLicenseClasses,
} from "@/services/db/fahrschule/ausbildungsnachweis-service.js";
import { getLanguageFromReq } from "@/utils/response-translation-helper.js";
import { translateError, translateSuccess } from "@/utils/translate.js";
import { BadRequestError } from "@/middleware/appError.js";

/**
 * @desc    Get available license classes for a student
 * @route   GET /api/v1/fahrschule/students/:studentId/ausbildungsnachweis/classes
 * @access  Private (requires admin/staff access)
 */
export const getStudentLicenseClassesController: RequestHandler = asyncHandler(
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

      const classes = await getStudentLicenseClasses(studentId, branchId);

      res.status(200).json({
        success: true,
        data: classes,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Get student training data for ausbildungsnachweis
 * @route   GET /api/v1/fahrschule/students/:studentId/ausbildungsnachweis/data
 * @access  Private (requires admin/staff access)
 */
export const getStudentTrainingDataController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { classId, branchId } = req.query;

      if (!branchId || typeof branchId !== "string") {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "branchId" })
        );
      }

      if (!classId || typeof classId !== "string") {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "classId" })
        );
      }

      const data = await getStudentTrainingData(studentId, classId, branchId);

      res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @desc    Generate ausbildungsnachweis PDF for a student
 * @route   POST /api/v1/fahrschule/students/:studentId/ausbildungsnachweis
 * @access  Private (requires admin/staff access)
 */
export const generateAusbildungsnachweisController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { classId, branchId } = req.body;

      // Validate required fields
      if (!classId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "classId" })
        );
      }

      if (!branchId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "branchId" })
        );
      }

      // Generate PDF
      const { buffer, filename } = await generateAusbildungsnachweisPDF({
        studentId,
        classId,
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
 * @desc    Generate ausbildungsnachweis PDF preview (returns base64)
 * @route   POST /api/v1/fahrschule/students/:studentId/ausbildungsnachweis/preview
 * @access  Private (requires admin/staff access)
 */
export const previewAusbildungsnachweisController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { classId, branchId } = req.body;

      // Validate required fields
      if (!classId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "classId" })
        );
      }

      if (!branchId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "branchId" })
        );
      }

      // Generate preview (base64)
      const result = await generateAusbildungsnachweisPreview({
        studentId,
        classId,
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
 * @desc    Send ausbildungsnachweis via email
 * @route   POST /api/v1/fahrschule/students/:studentId/ausbildungsnachweis/send
 * @access  Private (requires admin/staff access)
 */
export const sendAusbildungsnachweisController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const { studentId } = req.params;
      const { classId, branchId, recipientEmail, recipientName } = req.body;

      // Validate required fields
      if (!classId) {
        throw new BadRequestError(
          translateError("validation.field_required", language, { field: "classId" })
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

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(recipientEmail)) {
        throw new BadRequestError(translateError("validation.invalid_email", language));
      }

      // Send email
      const result = await sendAusbildungsnachweisEmail({
        studentId,
        classId,
        branchId,
        recipientEmail,
        recipientName,
      });

      if (!result.success) {
        throw new BadRequestError(
          translateError("ausbildungsnachweis.email_send_failed", language, {
            error: result.error || "",
          })
        );
      }

      res.status(200).json({
        success: true,
        message: translateSuccess("ausbildungsnachweis.email_sent", language),
        data: {
          messageId: result.messageId,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
