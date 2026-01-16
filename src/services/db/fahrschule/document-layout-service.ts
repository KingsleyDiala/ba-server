import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { uploadFileService } from "./files-service.js";
import { getFileSignedUrl } from "../../files/signedUrlService.js";
import { env } from "@/config/env.js";
import sharp from "sharp";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";

// S3 Client for file deletion
const s3Client = new S3Client({
  region: env.AWS_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

// Logo upload specific configurations
const LOGO_MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB
const SIGNATURE_MAX_FILE_SIZE = 1 * 1024 * 1024; // 1MB
const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
];
const LOGO_FORM_FIELD_NAME = "logo";
const SIGNATURE_FORM_FIELD_NAME = "signature";
const DEFAULT_PAGE_MARGINS = {
  top: 72, // 1 inch in points (72 points = 1 inch)
  right: 72,
  bottom: 72,
  left: 72,
};

// Validation constraints
const MARGIN_MIN_VALUE = 0;
const MARGIN_MAX_VALUE = 500;
const POINTS_PER_INCH = 72;

type LogoType = "SQUARE" | "HORIZONTAL" | "VERTICAL";
type LogoPosition =
  | "TOP_LEFT"
  | "TOP_CENTER"
  | "TOP_RIGHT"
  | "HEADER_LEFT"
  | "HEADER_CENTER"
  | "HEADER_RIGHT";

interface LogoUploadData {
  name: string;
  data: Buffer;
  mimetype: string;
  size: number;
}

interface SignatureUploadData {
  name: string;
  data: Buffer;
  mimetype: string;
  size: number;
}

interface UpdateLayoutConfigData {
  logo_position?: LogoPosition;
  page_margins?: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
}

/**
 * Validates image file signature (magic bytes) for PNG files
 * A valid PNG file starts with: 89 50 4E 47 0D 0A 1A 0A
 * If it starts with EF BF BD, the file was corrupted during upload (UTF-8 encoding issue)
 */
function validateImageSignature(data: Buffer, mimetype: string): void {
  // PNG magic bytes (first 8 bytes)
  const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  // UTF-8 replacement character signature (indicates corruption)
  const UTF8_REPLACEMENT = [0xef, 0xbf, 0xbd];

  // Check for UTF-8 corruption marker (applies to all file types)
  if (
    data.length >= 3 &&
    data[0] === UTF8_REPLACEMENT[0] &&
    data[1] === UTF8_REPLACEMENT[1] &&
    data[2] === UTF8_REPLACEMENT[2]
  ) {
    throw new BadRequestError(
      "Image file is corrupted - the file data appears to have been incorrectly encoded. Please try selecting the file again."
    );
  }

  // For PNG files, validate the PNG signature
  if (mimetype.toLowerCase() === "image/png") {
    if (data.length < 8) {
      throw new BadRequestError("PNG file is too small to be valid");
    }

    let isValidPng = true;
    for (let i = 0; i < 8; i++) {
      if (data[i] !== PNG_SIGNATURE[i]) {
        isValidPng = false;
        break;
      }
    }

    if (!isValidPng) {
      console.warn(
        `Invalid PNG signature. First 8 bytes (hex): ${data.slice(0, 8).toString("hex")}`
      );
      throw new BadRequestError(
        "Invalid PNG file - the file does not have a valid PNG signature. Please ensure you are uploading a PNG image."
      );
    }
  }
}

/**
 * Validates logo file upload constraints
 */
function validateLogoFile(file: LogoUploadData): void {
  // Check file size
  if (file.size > LOGO_MAX_FILE_SIZE) {
    throw new BadRequestError(
      `Logo file size exceeds maximum allowed size of ${LOGO_MAX_FILE_SIZE / (1024 * 1024)}MB`
    );
  }

  // Check file type
  if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype.toLowerCase())) {
    throw new BadRequestError(
      `Invalid logo file type. Allowed types: ${ALLOWED_IMAGE_TYPES.join(", ")}`
    );
  }

  // Check file has data
  if (!file.data || file.data.length === 0) {
    throw new BadRequestError("Logo file data is empty");
  }

  // Ensure file.data is a Buffer (not a string or other type)
  const buffer = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data);

  // Validate image file signature to detect corruption
  validateImageSignature(buffer, file.mimetype);
}

/**
 * Analyzes image dimensions to determine logo type
 */
async function detectLogoType(imageBuffer: Buffer): Promise<LogoType> {
  try {
    const metadata = await sharp(imageBuffer).metadata();

    if (!metadata.width || !metadata.height) {
      throw new BadRequestError("Unable to read image dimensions");
    }

    const aspectRatio = metadata.width / metadata.height;

    // Define aspect ratio thresholds
    if (aspectRatio >= 0.8 && aspectRatio <= 1.2) {
      return "SQUARE"; // Nearly square (±20% tolerance)
    } else if (aspectRatio > 1.2) {
      return "HORIZONTAL"; // Wider than tall
    } else {
      return "VERTICAL"; // Taller than wide
    }
  } catch (error) {
    throw new BadRequestError(`Invalid image file: ${error.message}`);
  }
}

/**
 * Uploads logo to private S3 bucket and creates file record
 */
export async function uploadLogoService({
  file,
  tx,
}: {
  file: LogoUploadData;
  tx?: Prisma.TransactionClient;
}): Promise<{
  fileRecord: any;
  logoType: LogoType;
}> {
  // Validate file constraints
  validateLogoFile(file);

  // Detect logo type from image dimensions
  const logoType = await detectLogoType(file.data);

  // Upload to private S3 bucket
  const { fileRecord } = await uploadFileService({
    file: {
      name: `logo_${Date.now()}_${file.name}`,
      data: file.data,
      mimetype: file.mimetype,
      size: file.size,
    },
    bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
    tx,
  });

  return { fileRecord, logoType };
}

/**
 * Validates signature file upload constraints
 */
function validateSignatureFile(file: SignatureUploadData): void {
  // Check file size
  if (file.size > SIGNATURE_MAX_FILE_SIZE) {
    throw new BadRequestError(
      `Signature file size exceeds maximum allowed size of ${SIGNATURE_MAX_FILE_SIZE / (1024 * 1024)}MB`
    );
  }

  // Check file type - signatures should be PNG for transparency
  if (file.mimetype.toLowerCase() !== "image/png") {
    throw new BadRequestError("Signature file must be PNG format");
  }

  // Check file has data
  if (!file.data || file.data.length === 0) {
    throw new BadRequestError("Signature file data is empty");
  }

  // Ensure file.data is a Buffer (not a string or other type)
  const buffer = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data);

  // Validate PNG file signature to detect corruption
  validateImageSignature(buffer, file.mimetype);
}

/**
 * Uploads signature to private S3 bucket and creates file record
 */
export async function uploadSignatureService({
  file,
  tx,
}: {
  file: SignatureUploadData;
  tx?: Prisma.TransactionClient;
}): Promise<{ fileRecord: any }> {
  // Validate file constraints
  validateSignatureFile(file);

  // Upload to private S3 bucket
  const { fileRecord } = await uploadFileService({
    file: {
      name: `school_signature_${Date.now()}.png`,
      data: file.data,
      mimetype: file.mimetype,
      size: file.size,
    },
    bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
    tx,
  });

  return { fileRecord };
}

/**
 * Deletes a file from S3 bucket
 */
async function deleteFileFromS3(bucket: string, fileName: string): Promise<void> {
  try {
    const deleteCommand = new DeleteObjectCommand({
      Bucket: bucket,
      Key: fileName,
    });
    await s3Client.send(deleteCommand);
  } catch (error) {
    console.warn(`Failed to delete file ${fileName} from S3:`, error);
    // Don't throw - we still want to remove from database even if S3 deletion fails
  }
}

/**
 * Removes signature file from both S3 and database
 */
async function removeSignatureFileService({
  fileId,
  tx,
}: {
  fileId: string;
  tx?: Prisma.TransactionClient;
}): Promise<void> {
  const client = tx || prisma;

  // Get file record to know the S3 location
  const fileRecord = await client.file.findUnique({
    where: { id: fileId },
  });

  if (fileRecord) {
    // Delete from S3
    await deleteFileFromS3(fileRecord.bucket, fileRecord.file_name);

    // Delete from database (hard delete since File model doesn't have soft delete)
    await client.file.delete({
      where: { id: fileId },
    });
  }
}

/**
 * Updates the global document layout configuration
 */
export async function updateDocumentLayoutConfigService({
  data,
  logoFile,
  signatureFile,
  removeSignature,
}: {
  data: UpdateLayoutConfigData;
  logoFile?: LogoUploadData;
  signatureFile?: SignatureUploadData;
  removeSignature?: boolean;
}): Promise<any> {
  return await prisma.$transaction(
    async tx => {
      // Get the current configuration (should only be one)
      const existingConfig = await tx.documentLayoutConfiguration.findFirst({
        where: { deleted_at: null },
        include: {
          logo_file: true,
          signature_file: true,
        },
      });

      if (!existingConfig) {
        throw new NotFoundError("Document layout configuration not found");
      }

      let logoFileId = existingConfig.logo_file_id;
      let logoType = existingConfig.logo_type;
      let signatureFileId = existingConfig.signature_file_id;

      // Upload new logo if provided
      if (logoFile) {
        const logoUploadResult = await uploadLogoService({ file: logoFile, tx });
        logoFileId = logoUploadResult.fileRecord.id;
        logoType = logoUploadResult.logoType;
      }

      // Handle signature removal
      if (removeSignature && existingConfig.signature_file_id) {
        // Remove the old signature file from S3 and database
        await removeSignatureFileService({
          fileId: existingConfig.signature_file_id,
          tx,
        });
        signatureFileId = null;
      }
      // Upload new signature if provided (and not removing)
      else if (signatureFile && !removeSignature) {
        // If there's an existing signature, remove it first
        if (existingConfig.signature_file_id) {
          await removeSignatureFileService({
            fileId: existingConfig.signature_file_id,
            tx,
          });
        }
        const signatureUploadResult = await uploadSignatureService({ file: signatureFile, tx });
        signatureFileId = signatureUploadResult.fileRecord.id;
      }

      // Update configuration
      const updateData: any = {
        logo_file_id: logoFileId,
        logo_type: logoType,
        signature_file_id: signatureFileId,
      };

      // Only include logo_position if explicitly provided
      if (data.logo_position !== undefined) {
        updateData.logo_position = data.logo_position;
      }

      // Only include page_margins if explicitly provided
      // Use Object.keys check to ensure we update even when margins contain 0 values
      if (data.page_margins !== undefined && data.page_margins !== null) {
        // Ensure it's a proper object, not a string
        if (typeof data.page_margins === "string") {
          try {
            updateData.page_margins = JSON.parse(data.page_margins);
          } catch {
            throw new BadRequestError("Invalid page_margins format");
          }
        } else {
          updateData.page_margins = data.page_margins;
        }
      }

      const updatedConfig = await tx.documentLayoutConfiguration.update({
        where: { id: existingConfig.id },
        data: updateData,
        include: {
          logo_file: true,
          signature_file: true,
        },
      });

      return updatedConfig;
    },
    {
      maxWait: 10000, // Maximum time to wait to start transaction (10 seconds)
      timeout: 30000, // Maximum time transaction can run (30 seconds) - allows for S3 uploads
    }
  );
}

/**
 * Validates and normalizes page margins to ensure all values are numbers
 * Explicitly handles 0 as a valid value and converts string numbers to actual numbers
 */
function normalizePageMargins(margins: any): typeof DEFAULT_PAGE_MARGINS {
  if (!margins || typeof margins !== "object") {
    return DEFAULT_PAGE_MARGINS;
  }

  // Helper to convert to number safely
  const toNumber = (val: any, defaultVal: number): number => {
    if (typeof val === "number" && !isNaN(val)) {
      return val;
    }
    if (typeof val === "string") {
      const parsed = parseFloat(val);
      if (!isNaN(parsed)) {
        return parsed;
      }
    }
    return defaultVal;
  };

  return {
    top: toNumber(margins.top, DEFAULT_PAGE_MARGINS.top),
    right: toNumber(margins.right, DEFAULT_PAGE_MARGINS.right),
    bottom: toNumber(margins.bottom, DEFAULT_PAGE_MARGINS.bottom),
    left: toNumber(margins.left, DEFAULT_PAGE_MARGINS.left),
  };
}

/**
 * Gets the global document layout configuration
 */
export async function getDocumentLayoutConfigService(): Promise<any | null> {
  const config = await prisma.documentLayoutConfiguration.findFirst({
    where: { deleted_at: null },
    include: {
      logo_file: true,
      signature_file: true,
    },
    orderBy: { created_at: "desc" },
  });

  if (!config) {
    return null;
  }

  // Normalize page margins to ensure they're valid
  config.page_margins = normalizePageMargins(config.page_margins);

  // Generate presigned URL for logo if it exists
  if (config.logo_file_id && config.logo_file) {
    try {
      const logoUrl = await getFileSignedUrl(config.logo_file_id, 7200); // 2 hour expiry for PDF generation
      // Replace the URL in the logo_file object
      config.logo_file.url = logoUrl;
    } catch (error) {
      console.warn(`Failed to generate presigned URL for logo file ${config.logo_file_id}:`, error);
      // Keep the original URL if presigned URL generation fails
    }
  }

  // Generate presigned URL for signature if it exists
  if (config.signature_file_id && config.signature_file) {
    try {
      const signatureUrl = await getFileSignedUrl(config.signature_file_id, 7200); // 2 hour expiry for PDF generation
      // Replace the URL in the signature_file object
      config.signature_file.url = signatureUrl;
    } catch (error) {
      console.warn(
        `Failed to generate presigned URL for signature file ${config.signature_file_id}:`,
        error
      );
      // Keep the original URL if presigned URL generation fails
    }
  }

  return config;
}

/**
 * Gets default page margins configuration
 */
export function getDefaultPageMargins() {
  return DEFAULT_PAGE_MARGINS;
}

export type { LogoType, LogoPosition, LogoUploadData, SignatureUploadData, UpdateLayoutConfigData };

export {
  LOGO_MAX_FILE_SIZE,
  SIGNATURE_MAX_FILE_SIZE,
  ALLOWED_IMAGE_TYPES,
  LOGO_FORM_FIELD_NAME,
  SIGNATURE_FORM_FIELD_NAME,
  MARGIN_MIN_VALUE,
  MARGIN_MAX_VALUE,
  POINTS_PER_INCH,
};
