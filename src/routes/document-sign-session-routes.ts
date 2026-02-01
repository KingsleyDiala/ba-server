import express from "express";
import {
  createSignSessionController,
  getDocumentsController,
  invalidateSessionController,
  signDocumentController,
} from "../controllers/document-sign-session-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";
import {
  validateCreateSignSession,
  validateToken,
  validateSignDocument,
} from "../middleware/validators/document-sign-session-validators.js";
import { generateSignSessionRateLimiter } from "../middleware/rateLimiterMiddlware.js";
import auditLogMiddleware from "../middleware/auditLogMiddleware.js";

const documentSignSessionRoutes = express.Router();

/**
 * @route   POST /api/v1/document-sign-sessions
 * @desc    Create a new document sign session (generates QR code token)
 * @access  Private - requires GENERATE_DOCUMENT_QR permission
 */
documentSignSessionRoutes.post(
  "/",
  authenticateAccount,
  authorizeAccountPermissions(["GENERATE_DOCUMENT_QR"]),
  generateSignSessionRateLimiter,
  validateCreateSignSession,
  auditLogMiddleware("DocumentSignSession"),
  createSignSessionController
);

/**
 * @route   GET /api/v1/document-sign-sessions/:token
 * @desc    Validate token and get documents to sign
 * @access  Public - token-based authentication
 */
documentSignSessionRoutes.get("/:token", validateToken, getDocumentsController);

/**
 * @route   POST /api/v1/document-sign-sessions/:token/sign
 * @desc    Sign a document using the session token
 * @access  Public - token-based authentication
 */
documentSignSessionRoutes.post(
  "/:token/sign",
  validateToken,
  validateSignDocument,
  auditLogMiddleware("StudentDocument"),
  signDocumentController
);

/**
 * @route   DELETE /api/v1/document-sign-sessions/:token
 * @desc    Invalidate a sign session
 * @access  Public - token-based authentication
 */
documentSignSessionRoutes.delete("/:token", validateToken, invalidateSessionController);

export default documentSignSessionRoutes;
