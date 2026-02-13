import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { UploadedFile } from "express-fileupload";
import { AttendanceStatus } from "@prisma/client";
import { env } from "@/config/env.js";
import { uploadWithCleanup, robustDeleteFile } from "@/services/files/robustFileOps.js";
import {
  getAttendancesByLessonService,
  getAttendanceService,
  signAttendanceService,
  updateAndSignAttendanceService,
  bulkUpdateAttendancesService,
  bulkSignAttendancesService,
  BulkAttendanceUpdate,
} from "@/services/db/fahrschule/lessonAttendanceService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { notifyFileOperationError } from "@/utils/admin-notification-helper.js";

// @desc        Get all attendances for a lesson
// route        GET api/v1/lessons/:lessonId/attendances
// @access      Private
const getAttendancesByLesson: RequestHandler<{ lessonId: string }> = asyncHandler(
  async (req, res, next) => {
    try {
      const { lessonId } = req.params;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const attendances = await getAttendancesByLessonService(lessonId);
      res.status(200).json({
        success: true,
        message: rm.attendance.attendancesRetrieved(),
        data: attendances,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get a single attendance record
// route        GET api/v1/attendances/:attendanceId
// @access      Private
const getAttendance: RequestHandler<{ attendanceId: string }> = asyncHandler(
  async (req, res, next) => {
    try {
      const { attendanceId } = req.params;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const attendance = await getAttendanceService(attendanceId);
      res.status(200).json({
        success: true,
        message: rm.attendance.retrieved(),
        data: attendance,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Request body interface for updating attendance
interface UpdateAttendanceBody {
  status?: AttendanceStatus;
}

// @desc        Update attendance status
// route        PATCH api/v1/attendances/:attendanceId
// @access      Private
const updateAttendance: RequestHandler<
  { attendanceId: string },
  {},
  UpdateAttendanceBody & { signature?: any }
> = asyncHandler(async (req, res, next) => {
  const { attendanceId } = req.params;
  const { status } = req.body;
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  // Check if signature file is uploaded
  let signature: UploadedFile | undefined;
  if (req.files && req.files.signature) {
    signature = Array.isArray(req.files.signature) ? req.files.signature[0] : req.files.signature;
  }

  let signatureId: string | undefined;

  try {
    // If signature is uploaded, upload to S3 first
    if (signature) {
      const privateBucket = env.AWS_S3_PRIVATE_BUCKET_NAME;
      signatureId = await uploadWithCleanup(
        signature,
        privateBucket ? { bucket: privateBucket } : undefined
      );
    }

    // Update attendance with optional signature
    const updated = await updateAndSignAttendanceService(attendanceId, { status }, signatureId);

    res.status(200).json({
      success: true,
      message: rm.attendance.updated(),
      data: updated,
    });
  } catch (error) {
    // If upload succeeded but DB update failed, clean up the uploaded file
    if (signatureId) {
      try {
        await robustDeleteFile(signatureId);
      } catch (cleanupErr) {
        console.error("Error during cleanup of uploaded signature file:", cleanupErr);
        // Notify admins of cleanup failure
        await notifyFileOperationError({
          operation: "cleanup",
          fileName: `attendance-signature-${signatureId}`,
          fileId: signatureId,
          errorMessage: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
        });
      }
    }
    next(error);
  }
});

// @desc        Sign attendance with signature file
// route        POST api/v1/attendances/:attendanceId/sign
// @access      Private
const signAttendance: RequestHandler<{ attendanceId: string }> = asyncHandler(
  async (req, res, next) => {
    const { attendanceId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Check if signature file is uploaded
    let signature: UploadedFile | undefined;
    if (req.files && req.files.signature) {
      signature = Array.isArray(req.files.signature) ? req.files.signature[0] : req.files.signature;
    }

    if (!signature) {
      res.status(400).json({
        success: false,
        message: rm.error.file.noFileUploaded(),
      });
      return;
    }

    let signatureId: string | undefined;

    try {
      // Upload signature to S3 private bucket
      const privateBucket = env.AWS_S3_PRIVATE_BUCKET_NAME;
      signatureId = await uploadWithCleanup(
        signature,
        privateBucket ? { bucket: privateBucket } : undefined
      );

      // Sign the attendance
      const signed = await signAttendanceService(attendanceId, signatureId);
      res.status(200).json({
        success: true,
        message: rm.attendance.signed(),
        data: signed,
      });
    } catch (error) {
      // Clean up uploaded file if DB update failed
      if (signatureId) {
        try {
          await robustDeleteFile(signatureId);
        } catch (cleanupErr) {
          console.error("Error during cleanup of uploaded signature file:", cleanupErr);
          // Notify admins of cleanup failure
          await notifyFileOperationError({
            operation: "cleanup",
            fileName: `attendance-signature-${signatureId}`,
            fileId: signatureId,
            errorMessage: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
          });
        }
      }
      next(error);
    }
  }
);

// Request body interface for bulk update
interface BulkUpdateAttendancesBody {
  updates: BulkAttendanceUpdate[];
}

// @desc        Bulk update attendance statuses for a lesson
// route        PATCH api/v1/lessons/:lessonId/attendances/bulk
// @access      Private
const bulkUpdateAttendances: RequestHandler<{ lessonId: string }, {}, BulkUpdateAttendancesBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const { lessonId } = req.params;
      const { updates } = req.body;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const updated = await bulkUpdateAttendancesService(lessonId, updates);
      res.status(200).json({
        success: true,
        message: rm.attendance.bulkUpdated(),
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  });

// Request body interface for bulk sign
interface BulkSignAttendancesBody {
  studentIds: string[];
}

// @desc        Bulk sign attendances for a lesson
// route        POST api/v1/lessons/:lessonId/attendances/bulk-sign
// @access      Private
const bulkSignAttendances: RequestHandler<{ lessonId: string }, {}, BulkSignAttendancesBody> =
  asyncHandler(async (req, res, next) => {
    const { lessonId } = req.params;
    const { studentIds } = req.body;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Check if signature file is uploaded
    let signature: UploadedFile | undefined;
    if (req.files && req.files.signature) {
      signature = Array.isArray(req.files.signature) ? req.files.signature[0] : req.files.signature;
    }

    if (!signature) {
      res.status(400).json({
        success: false,
        message: rm.error.file.noFileUploaded(),
      });
      return;
    }

    let signatureId: string | undefined;

    try {
      // Upload signature to S3 private bucket
      const privateBucket = env.AWS_S3_PRIVATE_BUCKET_NAME;
      signatureId = await uploadWithCleanup(
        signature,
        privateBucket ? { bucket: privateBucket } : undefined
      );

      // Bulk sign attendances
      const result = await bulkSignAttendancesService(lessonId, studentIds, signatureId);

      res.status(200).json({
        success: true,
        message: rm.attendance.bulkSigned(result.totalSigned),
        data: result,
      });
    } catch (error) {
      // Clean up uploaded file if DB operations failed
      if (signatureId) {
        try {
          await robustDeleteFile(signatureId);
        } catch (cleanupErr) {
          console.error("Error during cleanup of uploaded signature file:", cleanupErr);
          await notifyFileOperationError({
            operation: "cleanup",
            fileName: `bulk-sign-signature-${signatureId}`,
            fileId: signatureId,
            errorMessage: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
          });
        }
      }
      next(error);
    }
  });

export {
  getAttendancesByLesson,
  getAttendance,
  updateAttendance,
  signAttendance,
  bulkUpdateAttendances,
  bulkSignAttendances,
};
