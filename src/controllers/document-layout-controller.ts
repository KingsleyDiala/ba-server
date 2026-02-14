import { Request, Response, NextFunction, RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { UploadedFile } from "express-fileupload";
import { BadRequestError } from "@/middleware/appError.js";
import {
  updateDocumentLayoutConfigService,
  getDocumentLayoutConfigService,
  getDefaultPageMargins,
  LOGO_MAX_FILE_SIZE,
  ALLOWED_IMAGE_TYPES,
  LOGO_FORM_FIELD_NAME,
  SIGNATURE_MAX_FILE_SIZE,
  SIGNATURE_FORM_FIELD_NAME,
  MARGIN_MIN_VALUE,
  MARGIN_MAX_VALUE,
  POINTS_PER_INCH,
  type UpdateLayoutConfigData,
  type LogoUploadData,
  type SignatureUploadData,
} from "../services/db/fahrschule/document-layout-service.js";
import getDocumentLayoutTranslations from "../utils/document-layout-translations.js";

/**
 * Helper function to validate logo position
 */
function isValidLogoPosition(position: string): boolean {
  const validPositions = [
    "TOP_LEFT",
    "TOP_CENTER",
    "TOP_RIGHT",
    "HEADER_LEFT",
    "HEADER_CENTER",
    "HEADER_RIGHT",
  ];
  return validPositions.includes(position);
}

/**
 * Helper function to validate margin value
 */
function isValidMargin(value: any): boolean {
  const num = parseFloat(value);
  return !isNaN(num) && num >= MARGIN_MIN_VALUE && num <= MARGIN_MAX_VALUE;
}

/**
 * Helper function to extract logo file data from express-fileupload
 */
function extractLogoFile(
  file: UploadedFile | UploadedFile[] | undefined
): LogoUploadData | undefined {
  if (!file) {
    return undefined;
  }

  // Handle array of files - take first one
  const logoFile = Array.isArray(file) ? file[0] : file;

  // Validate file size
  if (logoFile.size > LOGO_MAX_FILE_SIZE) {
    throw new BadRequestError(
      `Logo file size exceeds maximum allowed size of ${LOGO_MAX_FILE_SIZE / (1024 * 1024)}MB`
    );
  }

  // Validate file type
  if (!ALLOWED_IMAGE_TYPES.includes(logoFile.mimetype.toLowerCase())) {
    throw new BadRequestError(
      `Invalid logo file type. Allowed types: ${ALLOWED_IMAGE_TYPES.join(", ")}`
    );
  }

  return {
    name: logoFile.name,
    data: logoFile.data,
    mimetype: logoFile.mimetype,
    size: logoFile.size,
  };
}

/**
 * Helper function to extract signature file data from express-fileupload
 */
function extractSignatureFile(
  file: UploadedFile | UploadedFile[] | undefined
): SignatureUploadData | undefined {
  if (!file) {
    return undefined;
  }

  // Handle array of files - take first one
  const signatureFile = Array.isArray(file) ? file[0] : file;

  // Validate file size
  if (signatureFile.size > SIGNATURE_MAX_FILE_SIZE) {
    throw new BadRequestError(
      `Signature file size exceeds maximum allowed size of ${SIGNATURE_MAX_FILE_SIZE / (1024 * 1024)}MB`
    );
  }

  // Validate file type - only PNG allowed for signatures
  if (signatureFile.mimetype.toLowerCase() !== "image/png") {
    throw new BadRequestError("Invalid signature file type. Only PNG images are allowed");
  }

  return {
    name: signatureFile.name,
    data: signatureFile.data,
    mimetype: signatureFile.mimetype,
    size: signatureFile.size,
  };
}

/**
 * Helper function to validate page margins object
 */
function validatePageMargins(margins: any): boolean {
  if (!margins || typeof margins !== "object") {
    return true; // Optional field
  }

  const requiredProps = ["top", "right", "bottom", "left"];
  for (const prop of requiredProps) {
    if (margins[prop] !== undefined && !isValidMargin(margins[prop])) {
      return false;
    }
  }
  return true;
}

/**
 * Updates the global document layout configuration
 * PATCH /api/admin/document-layout-config
 */
export const updateDocumentLayoutConfig: RequestHandler = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { logo_position, page_margins, remove_signature } = req.body;

      // Parse page_margins if it comes as a string (from form-data)
      let parsedMargins = page_margins;
      if (typeof page_margins === "string") {
        try {
          parsedMargins = JSON.parse(page_margins);
        } catch {
          throw new BadRequestError("Invalid page_margins format - must be a valid JSON object");
        }
      }

      // Validate optional fields
      if (logo_position && !isValidLogoPosition(logo_position)) {
        throw new BadRequestError("Invalid logo position");
      }

      if (!validatePageMargins(parsedMargins)) {
        throw new BadRequestError("Invalid page margins - values must be between 0 and 500 points");
      }

      // Extract logo file if provided
      const logoFile = extractLogoFile(req.files?.logo);

      // Extract signature file if provided
      const signatureFile = extractSignatureFile(req.files?.signature);

      // Check if signature should be removed (when remove_signature is "true" or true)
      const shouldRemoveSignature = remove_signature === "true" || remove_signature === true;

      const data: UpdateLayoutConfigData = {
        logo_position,
        page_margins: parsedMargins,
      };

      const layoutConfig = await updateDocumentLayoutConfigService({
        data,
        logoFile,
        signatureFile,
        removeSignature: shouldRemoveSignature,
      });

      res.json({
        success: true,
        message: "Document layout configuration updated successfully",
        data: layoutConfig,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Gets the global document layout configuration
 * GET /api/admin/document-layout-config
 */
export const getDocumentLayoutConfig: RequestHandler = asyncHandler(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const layoutConfig = await getDocumentLayoutConfigService();

      res.json({
        success: true,
        data: layoutConfig,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * Gets default page margins configuration and all options
 * GET /api/documents/layout-configs/defaults
 */
export const getDocumentLayoutDefaults: RequestHandler = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Get user's language preference (defaults to 'en')
      const language = (req as any).getLanguage ? (req as any).getLanguage() : "en";

      // Get translations for the user's language
      const translations = getDocumentLayoutTranslations(language);

      const defaults = {
        // Default values
        default_page_margins: getDefaultPageMargins(),
        default_logo_position: "TOP_LEFT",

        // All available options (enum values - these stay as server values)
        logo_types: ["SQUARE", "HORIZONTAL", "VERTICAL"],
        logo_positions: [
          "TOP_LEFT",
          "TOP_CENTER",
          "TOP_RIGHT",
          "HEADER_LEFT",
          "HEADER_CENTER",
          "HEADER_RIGHT",
        ],

        // File upload constraints
        max_logo_file_size: LOGO_MAX_FILE_SIZE,
        max_signature_file_size: SIGNATURE_MAX_FILE_SIZE,
        allowed_image_types: ALLOWED_IMAGE_TYPES,
        signature_allowed_types: ["image/png"], // Only PNG for signatures
        logo_form_field_name: LOGO_FORM_FIELD_NAME,
        signature_form_field_name: SIGNATURE_FORM_FIELD_NAME,

        // Validation constraints
        margin_constraints: {
          min_value: MARGIN_MIN_VALUE,
          max_value: MARGIN_MAX_VALUE,
          unit: "points",
          conversion_note: `${POINTS_PER_INCH} points = 1 inch`,
        },

        // Template information
        template_syntax: "handlebars",
        available_template_variables: {
          branch: ["name", "email", "phone", "address", "city", "postcode", "country"],
          document: ["type", "generated_at", "expires_at"],
        },

        // Business rules
        business_rules: {
          single_global_configuration: true,
          requires_authentication: true,
          required_permissions: {
            read: ["READ_DOCUMENT_TEMPLATE"],
            create: ["CREATE_DOCUMENT_TEMPLATE"],
            update: ["UPDATE_DOCUMENT_TEMPLATE"],
            delete: ["DELETE_DOCUMENT_TEMPLATE"],
          },
        },

        // Translations for user interface (display labels only)
        translations: {
          language: language,
          ...translations,
        },
      };

      res.json({
        success: true,
        message: "Default layout configuration options retrieved successfully",
        data: defaults,
      });
    } catch (error) {
      next(error);
    }
  }
);
