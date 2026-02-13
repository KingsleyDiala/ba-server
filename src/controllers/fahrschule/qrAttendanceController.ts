import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { AttendanceStatus, LessonStatus } from "@prisma/client";
import prisma from "@/prismaClient.js";
import { env } from "@/config/env.js";
import { generateAttendanceQrToken, validateAttendanceQrToken } from "@/utils/crypto-utils.js";
import { signAttendanceService } from "@/services/db/fahrschule/lessonAttendanceService.js";
import { uploadFileService } from "@/services/db/fahrschule/files-service.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BadRequestError, NotFoundError, ForbiddenError } from "@/middleware/appError.js";
import { logger } from "@/utils/logger.js";

// Localized lesson status labels for error messages
const LESSON_STATUS_LABELS: Record<string, Record<string, string>> = {
  de: {
    SCHEDULED: "Geplant",
    COMPLETED: "Abgeschlossen",
    MISSED: "Verpasst",
    CANCELLED: "Abgesagt",
    RESCHEDULED: "Verschoben",
    ARCHIVED: "Archiviert",
  },
  en: {
    SCHEDULED: "Scheduled",
    COMPLETED: "Completed",
    MISSED: "Missed",
    CANCELLED: "Cancelled",
    RESCHEDULED: "Rescheduled",
    ARCHIVED: "Archived",
  },
};

function getLocalizedStatus(status: string, language: string): string {
  return LESSON_STATUS_LABELS[language]?.[status] || LESSON_STATUS_LABELS["en"]?.[status] || status;
}

// =============================================================================
// GET /api/v1/fahrschule/lessons/:lessonId/qr-token
// Instructor generates a rotating QR attendance token
// =============================================================================
const getQrToken: RequestHandler<{ lessonId: string }> = asyncHandler(async (req, res, next) => {
  try {
    const { lessonId } = req.params;
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const instructorEntityId = (req.user as { entity_id?: string } | undefined)?.entity_id;

    if (!instructorEntityId) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }

    // Verify lesson exists, is SCHEDULED, and instructor is assigned
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId, deleted_at: null },
      select: {
        id: true,
        status: true,
        start: true,
        instructor_id: true,
      },
    });

    if (!lesson) {
      throw new NotFoundError(
        rm.error.general("validation.record_not_found", { entity: "Lesson" })
      );
    }

    // Only the assigned instructor can generate QR tokens
    if (lesson.instructor_id !== instructorEntityId) {
      throw new ForbiddenError(rm.error.auth.accessDenied());
    }

    // Lesson must be SCHEDULED
    if (lesson.status !== LessonStatus.SCHEDULED) {
      throw new BadRequestError(
        rm.error.general("validation.invalid_status", {
          entity: "lesson",
          status: getLocalizedStatus(lesson.status, language),
        })
      );
    }

    // Lesson must have started (allow a 5-minute early window)
    const now = new Date();
    const earlyWindow = new Date(lesson.start.getTime() - 5 * 60 * 1000);
    if (now < earlyWindow) {
      throw new BadRequestError(rm.error.general("validation.cannot_sign_before_lesson_start"));
    }

    // Generate token
    const token = generateAttendanceQrToken(lessonId, instructorEntityId);

    res.status(200).json({
      success: true,
      data: {
        token,
        lessonId,
        expiresInMs: 30000,
      },
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// POST /api/v1/fahrschule/lessons/:lessonId/student-self-sign
// Student scans QR code and signs their attendance
// =============================================================================
interface StudentSelfSignBody {
  qrToken: string;
  signatureBase64: string;
}

const studentSelfSign: RequestHandler<{ lessonId: string }, {}, StudentSelfSignBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const { lessonId } = req.params;
      const { qrToken, signatureBase64 } = req.body;
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const studentEntityId = (req.user as { entity_id?: string } | undefined)?.entity_id;

      if (!studentEntityId) {
        throw new ForbiddenError(rm.error.auth.accessDenied());
      }

      // 1. Look up lesson with instructor and students
      const lesson = await prisma.lesson.findUnique({
        where: { id: lessonId, deleted_at: null },
        select: {
          id: true,
          status: true,
          start: true,
          instructor_id: true,
          students: {
            where: { deleted_at: null },
            select: { id: true },
          },
        },
      });

      if (!lesson) {
        throw new NotFoundError(
          rm.error.general("validation.record_not_found", { entity: "Lesson" })
        );
      }

      // 2. Validate QR token
      if (!lesson.instructor_id) {
        throw new BadRequestError(
          rm.error.general("validation.record_not_found", { entity: "Instructor" })
        );
      }

      if (!validateAttendanceQrToken(qrToken, lessonId, lesson.instructor_id)) {
        throw new BadRequestError(rm.error.general("attendance.invalid_qr_token"));
      }

      // 3. Verify student is enrolled
      const isEnrolled = lesson.students.some(s => s.id === studentEntityId);
      if (!isEnrolled) {
        throw new BadRequestError(rm.error.general("attendance.not_enrolled"));
      }

      // 4. Lesson must be SCHEDULED
      if (lesson.status !== LessonStatus.SCHEDULED) {
        throw new BadRequestError(
          rm.error.general("validation.invalid_status", {
            entity: "lesson",
            status: getLocalizedStatus(lesson.status, language),
          })
        );
      }

      // 5. Lesson must have started
      const now = new Date();
      if (now < lesson.start) {
        throw new BadRequestError(rm.error.general("validation.cannot_sign_before_lesson_start"));
      }

      // 6. Find student's attendance record
      const attendance = await prisma.lessonAttendance.findFirst({
        where: {
          lesson_id: lessonId,
          student_id: studentEntityId,
          deleted_at: null,
        },
      });

      if (!attendance) {
        throw new NotFoundError(
          rm.error.general("validation.record_not_found", { entity: "Attendance" })
        );
      }

      // 7. Check: not already signed
      if (attendance.signature_id) {
        throw new BadRequestError(rm.error.general("attendance.already_signed"));
      }

      // 8. Check: not ABSENT/EXCUSED (explicit instructor decisions)
      if (
        attendance.status === AttendanceStatus.ABSENT ||
        attendance.status === AttendanceStatus.EXCUSED
      ) {
        throw new BadRequestError(
          rm.error.general("validation.invalid_status", {
            entity: "attendance",
            status: attendance.status,
          })
        );
      }

      // 9. Convert base64 → Buffer and upload to S3
      // Strip data URL prefix if present
      const base64Data = signatureBase64.includes(",")
        ? signatureBase64.split(",")[1]!
        : signatureBase64;

      const buffer = Buffer.from(base64Data, "base64");

      const privateBucket = env.AWS_S3_PRIVATE_BUCKET_NAME;
      const { fileRecord } = await uploadFileService({
        file: {
          name: "signature.png",
          data: buffer,
          mimetype: "image/png",
          size: buffer.length,
        },
        bucket: privateBucket,
      });

      // 10. Sign the attendance using existing service (handles progress counting)
      const signed = await signAttendanceService(attendance.id, fileRecord.id);

      logger.info("Student self-sign completed", {
        lessonId,
        studentEntityId,
        attendanceId: attendance.id,
        signatureFileId: fileRecord.id,
      });

      res.status(200).json({
        success: true,
        message: rm.attendance.signed(),
        data: signed,
      });
    } catch (error) {
      next(error);
    }
  }
);

export { getQrToken, studentSelfSign };
