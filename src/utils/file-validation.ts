/**
 * File Validation Utility
 * Provides magic byte (MIME type) validation for uploaded files
 * to prevent malicious file uploads disguised as allowed types.
 */

import { fileTypeFromBuffer } from "file-type";
import { BadRequestError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// =============================================================================
// Allowed File Types
// =============================================================================

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
] as const;

export const ALLOWED_DOCUMENT_TYPES = ["application/pdf"] as const;

export const ALLOWED_ALL_TYPES = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOCUMENT_TYPES] as const;

// =============================================================================
// Types
// =============================================================================

export interface ValidatedFile {
  /** The MIME type detected from file content (magic bytes) */
  detectedType: string;
  /** The MIME type claimed by the client */
  claimedType: string;
  /** Whether the detected type matches the claimed type */
  typesMatch: boolean;
}

export interface FileValidationOptions {
  /** Maximum file size in bytes (optional) */
  maxSize?: number;
  /** Whether to throw if types don't match (default: false) */
  requireTypeMatch?: boolean;
}

// =============================================================================
// Validation Functions
// =============================================================================

/**
 * Validate file content by checking magic bytes against allowed types
 *
 * @param buffer - File content buffer
 * @param claimedMimeType - MIME type claimed by client
 * @param allowedTypes - Array of allowed MIME types
 * @param options - Validation options
 * @returns Validated file information
 * @throws BadRequestError if file is invalid
 */
export async function validateFileContent(
  buffer: Buffer,
  claimedMimeType: string,
  allowedTypes: readonly string[],
  options: FileValidationOptions = {}
): Promise<ValidatedFile> {
  const sm = serviceMessages;

  // Check file size if specified
  if (options.maxSize && buffer.length > options.maxSize) {
    throw new BadRequestError(sm.file.fileTooLarge());
  }

  // SVG handling (text-based, no magic bytes)
  if (claimedMimeType === "image/svg+xml") {
    const content = buffer.toString("utf8", 0, Math.min(1000, buffer.length));
    if (!content.includes("<svg") && !content.includes("<?xml")) {
      throw new BadRequestError(sm.file.invalidFileType());
    }
    return {
      detectedType: "image/svg+xml",
      claimedType: claimedMimeType,
      typesMatch: true,
    };
  }

  // Detect actual file type from magic bytes
  const detectedType = await fileTypeFromBuffer(buffer);

  // Check if detected type is in allowed list
  if (!detectedType || !allowedTypes.includes(detectedType.mime)) {
    throw new BadRequestError(sm.file.invalidFileType());
  }

  const typesMatch = claimedMimeType === detectedType.mime;

  // Optionally require type match
  if (options.requireTypeMatch && !typesMatch) {
    throw new BadRequestError(sm.file.mimeTypeMismatch());
  }

  return {
    detectedType: detectedType.mime,
    claimedType: claimedMimeType,
    typesMatch,
  };
}

/**
 * Validate an image file
 *
 * @param buffer - File content buffer
 * @param claimedMimeType - MIME type claimed by client
 * @param maxSize - Maximum file size in bytes (optional)
 * @returns Validated file information
 * @throws BadRequestError if file is invalid
 */
export async function validateImageFile(
  buffer: Buffer,
  claimedMimeType: string,
  maxSize?: number
): Promise<ValidatedFile> {
  return validateFileContent(buffer, claimedMimeType, ALLOWED_IMAGE_TYPES, { maxSize });
}

/**
 * Validate a PDF document file
 *
 * @param buffer - File content buffer
 * @param claimedMimeType - MIME type claimed by client
 * @param maxSize - Maximum file size in bytes (optional)
 * @returns Validated file information
 * @throws BadRequestError if file is invalid
 */
export async function validatePdfFile(
  buffer: Buffer,
  claimedMimeType: string,
  maxSize?: number
): Promise<ValidatedFile> {
  return validateFileContent(buffer, claimedMimeType, ALLOWED_DOCUMENT_TYPES, { maxSize });
}

/**
 * Validate any allowed file type (images + documents)
 *
 * @param buffer - File content buffer
 * @param claimedMimeType - MIME type claimed by client
 * @param maxSize - Maximum file size in bytes (optional)
 * @returns Validated file information
 * @throws BadRequestError if file is invalid
 */
export async function validateFile(
  buffer: Buffer,
  claimedMimeType: string,
  maxSize?: number
): Promise<ValidatedFile> {
  return validateFileContent(buffer, claimedMimeType, ALLOWED_ALL_TYPES, { maxSize });
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Get human-readable file size
 */
export function formatFileSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  let unitIndex = 0;
  let size = bytes;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * Check if a MIME type is an image
 */
export function isImageMimeType(mimeType: string): boolean {
  return ALLOWED_IMAGE_TYPES.includes(mimeType as (typeof ALLOWED_IMAGE_TYPES)[number]);
}

/**
 * Check if a MIME type is a document (PDF)
 */
export function isDocumentMimeType(mimeType: string): boolean {
  return ALLOWED_DOCUMENT_TYPES.includes(mimeType as (typeof ALLOWED_DOCUMENT_TYPES)[number]);
}
