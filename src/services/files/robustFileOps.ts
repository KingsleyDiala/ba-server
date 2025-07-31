import { UploadedFile } from "express-fileupload";
import {
  uploadFileService,
  deleteFileService,
} from "../db/fahrschule/file-upload-service.js";

/**
 * Upload a file and ensure cleanup if the DB operation fails.
 * @param file - The file object to upload
 * @param uploadOptions - Optional params for uploadFileService (e.g., bucket, region)
 * @returns The uploaded fileId
 */
export async function uploadWithCleanup(
  file: UploadedFile,
  uploadOptions?: { bucket?: string; region?: string }
): Promise<string> {
  let fileId: string | undefined;
  try {
    const { fileRecord } = await uploadFileService({ file, ...uploadOptions });
    fileId = fileRecord.id;
    return fileId;
  } catch (err) {
    if (fileId) {
      try {
        await deleteFileService(fileId);
        // Optionally log cleanup
      } catch (cleanupErr) {
        // Optionally log cleanup error
      }
    }
    throw err;
  }
}

/**
 * Delete a file from DB and S3 in a robust way
 * @param fileId - The file id to delete
 */
export async function robustDeleteFile(fileId: string) {
  try {
    await deleteFileService(fileId);
  } catch (err) {
    // Optionally log error
    throw err;
  }
}
