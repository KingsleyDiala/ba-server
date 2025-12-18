import { Request, Response, NextFunction } from "express";
import asyncHandler from "express-async-handler";
import { UploadedFile } from "express-fileupload";
import {
  uploadFileService,
  updateFileService,
  uploadMultipleFilesService,
  getFileService,
  listFilesService,
  deleteFileService,
} from "@/services/db/fahrschule/files-service.js";
import { BadRequestError } from "@/middleware/appError.js";
import { getFileSignedUrl, downloadFileFromS3 } from "@/services/files/signedUrlService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { env } from "@/config/env.js";

// Endpoint to get a signed URL for a file
export const getSignedFileUrlController = asyncHandler(async (req, res, next) => {
  try {
    const { fileId } = req.params;

    // Generate signed URL with 1 hour expiry (3600 seconds)
    const url = await getFileSignedUrl(fileId, 600);

    res.status(200).json({
      success: true,
      message: "Signed URL generated successfully",
      data: {
        download_url: url,
        expires_in: 3600,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Endpoint to force download a file (streams file through backend)
export const downloadFileController = asyncHandler(async (req, res, next) => {
  try {
    const { fileId } = req.params;

    // Get file stream and metadata from S3
    const { stream, contentType, contentLength, fileName, fileRecord } =
      await downloadFileFromS3(fileId);

    console.log(
      `Downloading file: ${fileName}, Type: ${contentType}, Size: ${contentLength}, Original: ${fileRecord.original_name}`
    );

    // Set headers to force download
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Content-Type", contentType || "application/octet-stream"); // Use actual content type from S3
    res.setHeader("Cache-Control", "no-cache");

    // Ensure proper binary handling for PDFs
    if (contentType === "application/pdf") {
      res.setHeader("Content-Transfer-Encoding", "binary");
    }

    // Set content length if available
    if (contentLength) {
      res.setHeader("Content-Length", contentLength.toString());
    }

    // Stream the file to the response
    stream.pipe(res);

    // Handle stream errors
    stream.on("error", error => {
      console.error("Error streaming file:", error);
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Error downloading file",
        });
      }
    });
  } catch (error) {
    next(error);
  }
});

export const uploadFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const file = req.files?.file as UploadedFile | UploadedFile[] | undefined;
      if (!file) {
        res.status(400).json({
          success: false,
          message: rm.error.file.noFileUploaded(),
          data: null,
        });
        return;
      }

      // Check if private bucket should be used
      const isPrivate = req.body.private === true || req.body.private === "true";
      const bucket = isPrivate ? env.AWS_S3_PRIVATE_BUCKET_NAME! : env.AWS_S3_BUCKET_NAME!;

      // Handle multiple files
      if (Array.isArray(file)) {
        const files = file.map(f => ({
          name: f.name,
          data: f.data,
          mimetype: f.mimetype,
          size: f.size,
        }));
        const results = await uploadMultipleFilesService({ files, bucket });
        res.status(201).json({
          success: true,
          message: rm.file.filesUploaded(),
          data: { files: results },
        });
      } else {
        // Single file
        const { fileRecord } = await uploadFileService({
          file: {
            name: file.name,
            data: file.data,
            mimetype: file.mimetype,
            size: file.size,
          },
          bucket,
        });
        res.status(201).json({
          success: true,
          message: rm.file.fileUploaded(),
          data: { file: fileRecord },
        });
      }
    } catch (error) {
      next(error);
    }
  }
);

export const updateFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const { fileId } = req.params;
      const file = req.files?.file as UploadedFile | undefined;
      if (!file) {
        res.status(400).json({
          success: false,
          message: rm.error.file.noFileUploaded(),
          data: null,
        });
        return;
      }
      const { fileRecord } = await updateFileService({
        fileId,
        file: {
          name: file.name,
          data: file.data,
          mimetype: file.mimetype,
          size: file.size,
        },
      });
      res.status(200).json({
        success: true,
        message: rm.file.fileUpdated(),
        data: { file: fileRecord },
      });
    } catch (error) {
      next(error);
    }
  }
);

export const getFileController = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { fileId } = req.params;
    const { fileRecord } = await getFileService(fileId);
    res.status(200).json({
      success: true,
      message: rm.file.fileRetrieved(),
      data: { file: fileRecord },
    });
  } catch (error) {
    next(error);
  }
});

export const listFilesController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const query = {
        id: req.query.id as string,
        bucket: req.query.bucket as string,
        file_name: req.query.file_name as string,
        original_name: req.query.original_name as string,
        type: req.query.type as string,
        created_at_from: req.query.created_at_from
          ? new Date(req.query.created_at_from as string)
          : undefined,
        created_at_to: req.query.created_at_to
          ? new Date(req.query.created_at_to as string)
          : undefined,
        size_min: req.query.size_min ? Number(req.query.size_min) : undefined,
        size_max: req.query.size_max ? Number(req.query.size_max) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      };
      const files = await listFilesService(query);
      res.status(200).json({
        success: true,
        message: rm.file.filesRetrieved(),
        data: { files, count: files.length },
      });
    } catch (error) {
      next(error);
    }
  }
);

export const deleteFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      // Support both single and multiple deletions
      const fileIds: string[] = req.body.fileIds || (req.params.fileId ? [req.params.fileId] : []);
      if (!fileIds.length) {
        throw new BadRequestError("No file id(s) provided");
      }
      const deletedFiles = [];
      for (const id of fileIds) {
        const { fileRecord } = await deleteFileService(id);
        deletedFiles.push(fileRecord);
      }
      res.status(200).json({
        success: true,
        message: fileIds.length > 1 ? rm.file.filesDeleted() : rm.file.fileDeleted(),
        data: { files: deletedFiles, count: deletedFiles.length },
      });
    } catch (error) {
      next(error);
    }
  }
);
