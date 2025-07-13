import { Request, Response, NextFunction } from "express";
import asyncHandler from "express-async-handler";
import { UploadedFile } from "express-fileupload";
import {
  uploadFileService,
  updateFileService,
  uploadMultipleFilesService,
} from "../../services/db/fahrschule/file-upload-service.js";

export const uploadFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = req.files?.file as UploadedFile | UploadedFile[] | undefined;
      if (!file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }
      // Handle multiple files
      if (Array.isArray(file)) {
        const files = file.map((f) => ({
          name: f.name,
          data: f.data,
          mimetype: f.mimetype,
          size: f.size,
        }));
        const results = await uploadMultipleFilesService({ files });
        res.json({ files: results });
      } else {
        // Single file
        const { fileUrl, fileRecord } = await uploadFileService({
          file: {
            name: file.name,
            data: file.data,
            mimetype: file.mimetype,
            size: file.size,
          },
        });
        res.json({ fileUrl, fileRecord });
      }
    } catch (error) {
      next(error);
    }
  }
);

export const updateFileController = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { fileId } = req.params;
      const file = req.files?.file as UploadedFile | undefined;
      if (!file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }
      const { fileUrl, fileRecord } = await updateFileService({
        fileId,
        file: {
          name: file.name,
          data: file.data,
          mimetype: file.mimetype,
          size: file.size,
        },
      });
      res.json({ fileUrl, fileRecord });
    } catch (error) {
      next(error);
    }
  }
);
