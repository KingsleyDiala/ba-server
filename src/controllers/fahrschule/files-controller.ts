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
import { getFileSignedUrl } from "@/services/files/signedUrlService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// Endpoint to get a signed URL for a file
export const getSignedFileUrlController = asyncHandler(async (req, res, next) => {
  try {
    const { fileId } = req.params;

    // Generate signed URL with 1 hour expiry (3600 seconds)
    const url = await getFileSignedUrl(fileId, 3600);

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

export const uploadFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const file = req.files?.file as UploadedFile | UploadedFile[] | undefined;
      if (!file) {
        res.status(400).json({ error: rm.error.file.noFileUploaded() });
        return;
      }
      // Handle multiple files
      if (Array.isArray(file)) {
        const files = file.map(f => ({
          name: f.name,
          data: f.data,
          mimetype: f.mimetype,
          size: f.size,
        }));
        const results = await uploadMultipleFilesService({ files });
        res.json({ files: results });
      } else {
        // Single file
        const { fileRecord } = await uploadFileService({
          file: {
            name: file.name,
            data: file.data,
            mimetype: file.mimetype,
            size: file.size,
          },
        });
        res.json({ fileRecord });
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
        res.status(400).json({ error: rm.error.file.noFileUploaded() });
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
      res.json({ fileRecord });
    } catch (error) {
      next(error);
    }
  }
);

export const getFileController = asyncHandler(async (req, res, next) => {
  try {
    const { fileId } = req.params;
    const { fileRecord } = await getFileService(fileId);
    res.status(200).json({ fileRecord });
  } catch (error) {
    next(error);
  }
});

export const listFilesController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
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
      res.status(200).json({ files });
    } catch (error) {
      next(error);
    }
  }
);

export const deleteFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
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
      res.status(204).json({ deletedFiles });
    } catch (error) {
      next(error);
    }
  }
);
