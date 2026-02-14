import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";
import { env } from "@/config/env.js";
import { Readable } from "stream";
import { logger } from "@/utils/logger.js";
import { isDevelopment, isTest, getEnvironment } from "@/utils/environment.js";

const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

// Validate S3 bucket configuration on startup
(() => {
  const bucketName = env.AWS_S3_PRIVATE_BUCKET_NAME;
  const environment = getEnvironment();

  if ((isDevelopment() || isTest()) && bucketName) {
    const lowerBucket = bucketName.toLowerCase();

    // Check if bucket name suggests it's for production
    const isProdBucket = lowerBucket.includes("prod") || lowerBucket.includes("production");

    // Check if bucket name contains any environment indicator
    const hasEnvIndicator =
      lowerBucket.includes("dev") ||
      lowerBucket.includes("test") ||
      lowerBucket.includes("staging") ||
      lowerBucket.includes("local");

    if (isProdBucket || !hasEnvIndicator) {
      logger.warn(`[S3] Potential production S3 bucket detected in ${environment} environment`, {
        bucketName,
        environment,
        recommendation:
          "Use separate S3 buckets for development, staging, and production environments to prevent data mixing. Bucket name should contain 'dev', 'test', 'staging', or 'local' to indicate the environment.",
      });
    }
  }
})();

export async function getFileSignedUrl(fileId: string, expiresInSeconds = 60) {
  // Get file record from DB
  const fileRecord = await prisma.file.findUnique({ where: { id: fileId } });
  if (!fileRecord) {
    throw new NotFoundError("File not found");
  }
  const bucket = fileRecord.bucket;
  const key = fileRecord.file_name;
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  const url = await getSignedUrl(s3Client, command, {
    expiresIn: expiresInSeconds,
  });
  return url;
}

export async function downloadFileFromS3(fileId: string) {
  // Get file record from DB
  const fileRecord = await prisma.file.findUnique({ where: { id: fileId } });
  if (!fileRecord) {
    throw new NotFoundError("File not found");
  }

  const bucket = fileRecord.bucket;
  const key = fileRecord.file_name;

  // Get object from S3
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  const response = await s3Client.send(command);

  if (!response.Body) {
    throw new NotFoundError("File content not found");
  }

  return {
    stream: response.Body as Readable,
    contentType: response.ContentType || "application/octet-stream",
    contentLength: response.ContentLength,
    fileName: fileRecord.original_name || fileRecord.file_name,
    fileRecord,
  };
}
