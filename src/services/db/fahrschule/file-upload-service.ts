import {
  S3Client,
  PutObjectCommand,
  ObjectCannedACL,
} from "@aws-sdk/client-s3";
import prisma from "../../../prismaClient.js";
import { BadRequestError } from "../../../../src/middleware/appError.js";
import { getS3FileUrl } from "../../../../src/utils/get-s3-file-url.js";

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

export async function uploadFileService({
  file,
  bucket = process.env.AWS_S3_BUCKET_NAME!,
  region = process.env.AWS_REGION!,
}: {
  file: {
    name: string;
    data: Buffer;
    mimetype: string;
    size: number;
  };
  bucket?: string;
  region?: string;
}) {
  if (!file) {
    throw new BadRequestError("No file provided");
  }
  const fileName = `${Date.now()}-${file.name}`;
  const params = {
    Bucket: bucket,
    Key: fileName,
    Body: file.data,
    ContentType: file.mimetype,
    // ACL: ObjectCannedACL.public_read,
  };
  await s3Client.send(new PutObjectCommand(params));

  const fileRecord = await prisma.file.create({
    data: {
      bucket,
      file_name: fileName,
      original_name: file.name,
      size: file.size,
      type: file.mimetype,
      url: getS3FileUrl({ bucket, region, fileName }),
    },
  });

  return { fileRecord };
}

export async function updateFileService({
  fileId,
  file,
  bucket = process.env.AWS_S3_BUCKET_NAME!,
  region = process.env.AWS_REGION!,
}: {
  fileId: string;
  file: {
    name: string;
    data: Buffer;
    mimetype: string;
    size: number;
  };
  bucket?: string;
  region?: string;
}) {
  if (!file) {
    throw new BadRequestError("No file provided");
  }
  // Find the existing file record
  const existingFile = await prisma.file.findUnique({ where: { id: fileId } });
  if (!existingFile) {
    throw new BadRequestError("File record not found");
  }
  // Use the same fileName or generate a new one
  const fileName = existingFile.file_name || `${Date.now()}-${file.name}`;
  const params = {
    Bucket: bucket,
    Key: fileName,
    Body: file.data,
    ContentType: file.mimetype,
    ACL: ObjectCannedACL.public_read,
  };
  await s3Client.send(new PutObjectCommand(params));

  // Update the file record in the database
  const updatedFileRecord = await prisma.file.update({
    where: { id: fileId },
    data: {
      bucket,
      file_name: fileName,
      original_name: file.name,
      size: file.size,
      type: file.mimetype,
      url: getS3FileUrl({ bucket, region, fileName }),
    },
  });

  return { fileRecord: updatedFileRecord };
}

export async function uploadMultipleFilesService({
  files,
  bucket = process.env.AWS_S3_BUCKET_NAME!,
  region = process.env.AWS_REGION!,
}: {
  files: Array<{
    name: string;
    data: Buffer;
    mimetype: string;
    size: number;
  }>;
  bucket?: string;
  region?: string;
}) {
  if (!files || files.length === 0) {
    throw new BadRequestError("No files provided");
  }
  const results = [];
  for (const file of files) {
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${
      file.name
    }`;
    const params = {
      Bucket: bucket,
      Key: fileName,
      Body: file.data,
      ContentType: file.mimetype,
    };
    await s3Client.send(new PutObjectCommand(params));
    const fileRecord = await prisma.file.create({
      data: {
        bucket,
        file_name: fileName,
        original_name: file.name,
        size: file.size,
        type: file.mimetype,
        url: getS3FileUrl({ bucket, region, fileName }),
      },
    });
    results.push({ fileRecord });
  }
  return results;
}
