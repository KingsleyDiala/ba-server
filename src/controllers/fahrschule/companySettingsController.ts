import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getCompanySettings as getSettings,
  updateCompanySettings as updateSettings,
  updateLogoFile,
  updateFaviconFile,
  CompanySettingsData,
  getCancellationPolicySettings,
  updateCancellationPolicySettings,
  CancellationPolicyTierInput,
} from "@/services/db/fahrschule/companySettings.js";
import {
  uploadFileService,
  deleteFileService,
} from "@/services/db/fahrschule/file-upload-service.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { BadRequestError } from "@/middleware/appError.js";

// Maximum file size for logo/favicon uploads (5 MB)
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

// Allowed image MIME types for logo/favicon
const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/svg+xml",
  "image/webp",
];

// @desc        Get company settings (singleton)
// @route       GET /api/v1/fahrschule/company-settings
// @access      Private (any authenticated user)
const getCompanySettings: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const settings = await getSettings();
    res.status(200).json(settings);
  } catch (error) {
    next(error);
  }
});

// @desc        Update company settings
// @route       PUT /api/v1/fahrschule/company-settings
// @access      Private (Admin/Owner only)
const updateCompanySettings: RequestHandler<{}, {}, Partial<CompanySettingsData>> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const updatedSettings = await updateSettings(req.body);

      res.status(200).json({
        data: updatedSettings,
        message: rm.general.dataSaved(),
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Upload company logo
// @route       POST /api/v1/fahrschule/company-settings/logo
// @access      Private (Admin/Owner only)
const uploadLogo: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!req.files || !("logo" in req.files)) {
      throw new BadRequestError(rm.error.file.noFileUploaded());
    }

    const file = req.files.logo as {
      name: string;
      data: Buffer;
      mimetype: string;
      size: number;
    };

    // Validate file size
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestError(rm.error.file.fileTooLarge());
    }

    // Validate file type
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      throw new BadRequestError(rm.error.file.invalidFileType());
    }

    // Get current settings to check for existing logo
    const currentSettings = await getSettings();

    // Delete old logo file if exists
    if (currentSettings.logo_file_id) {
      try {
        await deleteFileService(currentSettings.logo_file_id);
      } catch (deleteError) {
        // Log but don't fail - old file may already be deleted
        console.warn("Failed to delete old logo file:", currentSettings.logo_file_id, deleteError);
      }
    }

    // Upload new logo to public bucket
    const { fileRecord } = await uploadFileService({
      file: {
        name: file.name,
        data: file.data,
        mimetype: file.mimetype,
        size: file.size,
      },
    });

    // Update settings with new logo file ID
    const updatedSettings = await updateLogoFile(fileRecord.id);

    res.status(200).json({
      data: updatedSettings,
      message: rm.file.fileUploaded(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Delete company logo
// @route       DELETE /api/v1/fahrschule/company-settings/logo
// @access      Private (Admin/Owner only)
const deleteLogo: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const currentSettings = await getSettings();
    const logoFileId = currentSettings.logo_file_id;

    if (logoFileId) {
      // First update DB to remove reference (reversible)
      await updateLogoFile(null);

      // Then delete S3 file (if this fails, we have orphaned file but no broken reference)
      try {
        await deleteFileService(logoFileId);
      } catch (deleteError) {
        console.warn("Failed to delete logo file from S3:", logoFileId, deleteError);
      }
    }

    const updatedSettings = await getSettings();

    res.status(200).json({
      data: updatedSettings,
      message: rm.file.fileDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Upload company favicon
// @route       POST /api/v1/fahrschule/company-settings/favicon
// @access      Private (Admin/Owner only)
const uploadFavicon: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    if (!req.files || !("favicon" in req.files)) {
      throw new BadRequestError(rm.error.file.noFileUploaded());
    }

    const file = req.files.favicon as {
      name: string;
      data: Buffer;
      mimetype: string;
      size: number;
    };

    // Validate file size
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestError(rm.error.file.fileTooLarge());
    }

    // Validate file type
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      throw new BadRequestError(rm.error.file.invalidFileType());
    }

    // Get current settings to check for existing favicon
    const currentSettings = await getSettings();

    // Delete old favicon file if exists
    if (currentSettings.favicon_file_id) {
      try {
        await deleteFileService(currentSettings.favicon_file_id);
      } catch (deleteError) {
        // Log but don't fail - old file may already be deleted
        console.warn(
          "Failed to delete old favicon file:",
          currentSettings.favicon_file_id,
          deleteError
        );
      }
    }

    // Upload new favicon to public bucket
    const { fileRecord } = await uploadFileService({
      file: {
        name: file.name,
        data: file.data,
        mimetype: file.mimetype,
        size: file.size,
      },
    });

    // Update settings with new favicon file ID
    const updatedSettings = await updateFaviconFile(fileRecord.id);

    res.status(200).json({
      data: updatedSettings,
      message: rm.file.fileUploaded(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Delete company favicon
// @route       DELETE /api/v1/fahrschule/company-settings/favicon
// @access      Private (Admin/Owner only)
const deleteFavicon: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const currentSettings = await getSettings();
    const faviconFileId = currentSettings.favicon_file_id;

    if (faviconFileId) {
      // First update DB to remove reference (reversible)
      await updateFaviconFile(null);

      // Then delete S3 file (if this fails, we have orphaned file but no broken reference)
      try {
        await deleteFileService(faviconFileId);
      } catch (deleteError) {
        console.warn("Failed to delete favicon file from S3:", faviconFileId, deleteError);
      }
    }

    const updatedSettings = await getSettings();

    res.status(200).json({
      data: updatedSettings,
      message: rm.file.fileDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// Cancellation Policy Controllers
// ============================================================================

// @desc        Get cancellation policy settings and tiers
// @route       GET /api/v1/fahrschule/company-settings/cancellation-policy
// @access      Private (Admin/Owner only)
const getCancellationPolicy: RequestHandler = asyncHandler(async (_req, res, next) => {
  try {
    const policy = await getCancellationPolicySettings();
    res.status(200).json({
      data: policy,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Update cancellation policy settings and tiers
// @route       PUT /api/v1/fahrschule/company-settings/cancellation-policy
// @access      Private (Admin/Owner only)
const updateCancellationPolicy: RequestHandler<
  {},
  {},
  {
    enabled: boolean;
    default_cancellation_window_hours?: number;
    default_late_cancellation_fee_percent?: number;
    tiers: CancellationPolicyTierInput[];
  }
> = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const {
      enabled,
      default_cancellation_window_hours,
      default_late_cancellation_fee_percent,
      tiers,
    } = req.body;

    const updatedPolicy = await updateCancellationPolicySettings({
      enabled,
      default_cancellation_window_hours,
      default_late_cancellation_fee_percent,
      tiers: tiers || [],
    });

    res.status(200).json({
      data: updatedPolicy,
      message: rm.general.dataSaved(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  getCompanySettings,
  updateCompanySettings,
  uploadLogo,
  deleteLogo,
  uploadFavicon,
  deleteFavicon,
  getCancellationPolicy,
  updateCancellationPolicy,
};
