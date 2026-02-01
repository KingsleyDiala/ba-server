import { RequestHandler, Request } from "express";
import asyncHandler from "express-async-handler";
import jwt from "jsonwebtoken";
import {
  createDocumentSignSession,
  validateAndConsumeToken,
  getDocumentsForSignSession,
  invalidateSession,
  getDocumentSignatureCounts,
} from "../services/db/fahrschule/document-sign-session-service.js";
import { signStudentDocument } from "../services/document-service.js";
import { BadRequestError, UnauthorizedError } from "../middleware/appError.js";
import {
  createTranslationHelpers,
  getLanguageFromReq,
} from "../utils/response-translation-helper.js";
import { env } from "../config/env.js";
import prisma from "../prismaClient.js";
import { DocumentSignSessionStatus } from "@prisma/client";

// @desc        Create document sign session
// route        POST /api/v1/document-sign-sessions
// @access      Private (requires GENERATE_DOCUMENT_QR permission)
export const createSignSessionController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const account_id = req.user?.id;
      if (!account_id) {
        const { tError } = createTranslationHelpers(getLanguageFromReq(req));
        throw new BadRequestError(tError("auth.authentication_required"));
      }

      const { student_id, document_ids, branch_id } = req.body;

      // Validate required fields
      if (!student_id) {
        const { tError } = createTranslationHelpers(getLanguageFromReq(req));
        throw new BadRequestError(tError("validation.field_required", { field: "student_id" }));
      }

      const result = await createDocumentSignSession({
        student_id,
        issued_by: account_id,
        branch_id, // Optional - will use student's branch if not provided
        document_ids,
      });

      const { tSuccess } = createTranslationHelpers(getLanguageFromReq(req));

      res.status(201).json({
        success: true,
        message: tSuccess("document.signSessionCreated"),
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Calculate if a student is a minor based on their birthday
 * @param birthday - Birthday string in format "DD.MM.YYYY"
 * @returns true if student is under 18
 */
function calculateIsMinor(birthday: string | null): boolean {
  if (!birthday) {
    return false;
  }

  // Parse German date format "DD.MM.YYYY"
  const parts = birthday.split(".");
  if (parts.length !== 3) {
    return false;
  }

  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // JS months are 0-indexed
  const year = parseInt(parts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) {
    return false;
  }

  const birthDate = new Date(year, month, day);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age < 18;
}

// @desc        Validate token and get documents
// route        GET /api/v1/document-sign-sessions/:token
// @access      Public (token-based authentication)
export const getDocumentsController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const { token } = req.params;

      if (!token) {
        const { tError } = createTranslationHelpers(getLanguageFromReq(req));
        throw new BadRequestError(tError("validation.field_required", { field: "token" }));
      }

      // Validate token and mark session as IN_USE
      const sessionData = await validateAndConsumeToken(token);

      // Get documents with pre-signed URLs
      const documentsData = await getDocumentsForSignSession(sessionData.session.id);

      // Calculate if student is a minor
      const isMinor = calculateIsMinor(sessionData.student.birthday);

      res.status(200).json({
        success: true,
        data: {
          session: {
            id: sessionData.session.id,
            student: {
              id: sessionData.student.id,
              first_name: sessionData.student.first_name,
              last_name: sessionData.student.last_name,
              email: sessionData.student.email,
              branch_id: sessionData.student.branch_id,
            },
            branch: sessionData.branch,
            expires_at: sessionData.session.expires_at,
            status: sessionData.session.status,
          },
          is_minor: isMinor,
          guardians: isMinor ? sessionData.guardians : [],
          documents: documentsData.documents,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Invalidate session
// route        DELETE /api/v1/document-sign-sessions/:token
// @access      Public (token-based authentication)
export const invalidateSessionController: RequestHandler = asyncHandler(
  async (req: Request, res, next) => {
    try {
      const { token } = req.params;

      if (!token) {
        const { tError } = createTranslationHelpers(getLanguageFromReq(req));
        throw new BadRequestError(tError("validation.field_required", { field: "token" }));
      }

      // Validate token first
      const sessionData = await validateAndConsumeToken(token);

      // Invalidate the session
      await invalidateSession(sessionData.session.id);

      const { tSuccess } = createTranslationHelpers(getLanguageFromReq(req));

      res.status(200).json({
        success: true,
        message: tSuccess("document.signSessionInvalidated"),
      });
    } catch (error) {
      next(error);
    }
  }
);

// Interface for sign document request body
interface SignDocumentBody {
  student_id: string;
  document_id: string;
  signature: string; // Base64 encoded signature
  signature_type: "STUDENT" | "GUARDIAN";
  signer_name: string;
  guardian_id?: string;
}

// @desc        Sign a document using session token
// route        POST /api/v1/document-sign-sessions/:token/sign
// @access      Public (token-based authentication)
export const signDocumentController: RequestHandler = asyncHandler(
  async (req: Request<{ token: string }, any, SignDocumentBody>, res, next) => {
    try {
      const { token } = req.params;
      const { tError, tSuccess } = createTranslationHelpers(getLanguageFromReq(req));

      if (!token) {
        throw new BadRequestError(tError("validation.field_required", { field: "token" }));
      }

      // Verify JWT is valid (basic check)
      let payload: { session_id: string; student_id: string; jti: string };
      try {
        payload = jwt.verify(token, env.JWT_SECRET) as typeof payload;
      } catch (jwtError: any) {
        if (jwtError?.name === "TokenExpiredError") {
          throw new UnauthorizedError(
            "Your signing session has expired. Please scan a new QR code to start a new signing session."
          );
        }
        throw new UnauthorizedError(
          "Invalid signing session. Please scan a new QR code to start a new signing session."
        );
      }

      // Find the session in the database
      const session = await prisma.documentSignSession.findFirst({
        where: {
          id: payload.session_id,
          jti: payload.jti,
          student_id: payload.student_id,
        },
      });

      if (!session) {
        throw new BadRequestError(tError("document.sessionNotFound"));
      }

      // Check session status - must be IN_USE (already validated and accessed)
      if (session.status !== DocumentSignSessionStatus.IN_USE) {
        if (session.status === DocumentSignSessionStatus.USED) {
          throw new BadRequestError(
            "This signing session has already been completed. Please scan a new QR code to start a new signing session."
          );
        }
        if (session.status === DocumentSignSessionStatus.INVALIDATED) {
          throw new BadRequestError(
            "This signing session has been cancelled. Please scan a new QR code to start a new signing session."
          );
        }
        if (session.status === DocumentSignSessionStatus.EXPIRED) {
          throw new UnauthorizedError(
            "Your signing session has expired. Please scan a new QR code to start a new signing session."
          );
        }
        // ACTIVE status means it hasn't been consumed yet (should call GET first)
        throw new BadRequestError(
          "This signing session has not been properly started. Please go back and try scanning the QR code again."
        );
      }

      // Check if expired
      if (new Date() > session.expires_at) {
        await prisma.documentSignSession.update({
          where: { id: session.id },
          data: { status: DocumentSignSessionStatus.EXPIRED },
        });
        throw new UnauthorizedError(
          "Your signing session has expired. Please scan a new QR code to start a new signing session."
        );
      }

      const { student_id, document_id, signature, signature_type, signer_name } = req.body;

      // Verify the student_id matches the session
      if (student_id !== session.student_id) {
        throw new BadRequestError(tError("document.studentMismatch"));
      }

      // Verify the document is in the session's document list (if specific documents were requested)
      if (session.document_ids && session.document_ids.length > 0) {
        if (!session.document_ids.includes(document_id)) {
          throw new BadRequestError(tError("document.documentNotInSession"));
        }
      }

      // Prepare signature file data from base64
      const base64Data = signature.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");

      const fileData = {
        name: "signature.png",
        data: buffer,
        mimetype: "image/png",
        size: buffer.length,
      };

      // Map signature type to the format expected by signStudentDocument
      // STUDENT -> "student", GUARDIAN -> "guardian1"
      const mappedSignatureType = signature_type === "STUDENT" ? "student" : "guardian1";

      // Sign the document using the existing service function
      const language = getLanguageFromReq(req);
      const updatedDocument = await signStudentDocument(
        document_id,
        fileData,
        mappedSignatureType,
        {
          signerName: signer_name,
          confirmedIdentity: true, // Already confirmed in mobile app
          language,
        }
      );

      // Get signature counts using the shared helper function
      // This ensures consistency with getDocumentsForSignSession
      const signatureCounts = await getDocumentSignatureCounts(document_id);

      res.status(200).json({
        success: true,
        message: tSuccess("document.documentSigned"),
        data: {
          document: {
            id: updatedDocument.id,
            document_name: updatedDocument.document_name,
            document_type: updatedDocument.document_type,
            status: updatedDocument.status,
            signed_at: updatedDocument.signed_at,
            student_signed_at: updatedDocument.student_signed_at,
            guardian1_signed_at: updatedDocument.guardian1_signed_at,
            guardian2_signed_at: updatedDocument.guardian2_signed_at,
            signature_required: updatedDocument.signature_required,
            required_signatures_count: signatureCounts.required_signatures_count,
            completed_signatures_count: signatureCounts.completed_signatures_count,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
);
