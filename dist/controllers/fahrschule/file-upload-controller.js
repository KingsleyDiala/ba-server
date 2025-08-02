import asyncHandler from "express-async-handler";
import { uploadFileService, updateFileService, uploadMultipleFilesService, getFileService, listFilesService, deleteFileService, } from "../../services/db/fahrschule/file-upload-service.js";
import { BadRequestError } from "../../../src/middleware/appError.js";
import { getFileSignedUrl } from "../../services/files/signedUrlService.js";
// Example endpoint to get a signed URL for a file
export const getSignedFileUrlController = asyncHandler(async (req, res, next) => {
    try {
        const { fileId } = req.params;
        // Optionally: check user permissions here
        const url = await getFileSignedUrl(fileId, 60); // 60 seconds expiry
        res.status(200).json({ url });
    }
    catch (error) {
        next(error);
    }
});
export const uploadFileController = asyncHandler(async (req, res, next) => {
    try {
        const file = req.files?.file;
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
        }
        else {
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
    }
    catch (error) {
        next(error);
    }
});
export const updateFileController = asyncHandler(async (req, res, next) => {
    try {
        const { fileId } = req.params;
        const file = req.files?.file;
        if (!file) {
            res.status(400).json({ error: "No file uploaded" });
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
    }
    catch (error) {
        next(error);
    }
});
export const getFileController = asyncHandler(async (req, res, next) => {
    try {
        const { fileId } = req.params;
        const { fileRecord } = await getFileService(fileId);
        res.status(200).json({ fileRecord });
    }
    catch (error) {
        next(error);
    }
});
export const listFilesController = asyncHandler(async (req, res, next) => {
    try {
        const query = {
            id: req.query.id,
            bucket: req.query.bucket,
            file_name: req.query.file_name,
            original_name: req.query.original_name,
            type: req.query.type,
            created_at_from: req.query.created_at_from
                ? new Date(req.query.created_at_from)
                : undefined,
            created_at_to: req.query.created_at_to
                ? new Date(req.query.created_at_to)
                : undefined,
            size_min: req.query.size_min ? Number(req.query.size_min) : undefined,
            size_max: req.query.size_max ? Number(req.query.size_max) : undefined,
            limit: req.query.limit ? Number(req.query.limit) : undefined,
        };
        const files = await listFilesService(query);
        res.status(200).json({ files });
    }
    catch (error) {
        next(error);
    }
});
export const deleteFileController = asyncHandler(async (req, res, next) => {
    try {
        // Support both single and multiple deletions
        const fileIds = req.body.fileIds || (req.params.fileId ? [req.params.fileId] : []);
        if (!fileIds.length) {
            throw new BadRequestError("No file id(s) provided");
        }
        const deletedFiles = [];
        for (const id of fileIds) {
            const { fileRecord } = await deleteFileService(id);
            deletedFiles.push(fileRecord);
        }
        res.status(204).json({ deletedFiles });
    }
    catch (error) {
        next(error);
    }
});
//# sourceMappingURL=file-upload-controller.js.map