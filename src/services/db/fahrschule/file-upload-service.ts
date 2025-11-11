import {
  S3Client,
  PutObjectCommand,
  ObjectCannedACL,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import prisma from "../../../prismaClient.js";
import { BadRequestError } from "@/middleware/appError.js";
import { getS3FileUrl } from "@/utils/get-s3-file-url.js";
import { Prisma } from "@prisma/client";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { env } from "@/config/env.js";

const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

const AWS_S3_BUCKET_NAME = env.AWS_S3_BUCKET_NAME;

const include: Prisma.FileInclude = {
  students: { include: { image: true }, where: { deleted_at: null } },
  instructors: { include: { image: true }, where: { deleted_at: null } },
  users: { include: { image: true }, where: { deleted_at: null } },
  feat_images: true,
};

export async function uploadFileService({
  file,
  bucket = env.AWS_S3_BUCKET_NAME!,
  region = env.AWS_REGION!,
  tx,
}: {
  file: {
    name: string;
    data: Buffer;
    mimetype: string;
    size: number;
  };
  bucket?: string;
  region?: string;
  tx?: Prisma.TransactionClient;
}) {
  if (!file) {
    throw new BadRequestError(serviceMessages.file.noFileUploaded());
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

  const client = tx || prisma;
  const fileRecord = await client.file.create({
    data: {
      bucket,
      file_name: fileName,
      original_name: file.name,
      size: file.size,
      type: file.mimetype,
      url: getS3FileUrl({ bucket, region, fileName }),
    },
    include,
  });

  return { fileRecord };
}

export async function updateFileService({
  fileId,
  file,
  bucket = env.AWS_S3_BUCKET_NAME!,
  region = env.AWS_REGION!,
  tx,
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
  tx?: Prisma.TransactionClient;
}) {
  if (!file) {
    throw new BadRequestError(serviceMessages.file.noFileUploaded());
  }
  const client = tx || prisma;
  // Find the existing file record
  const existingFile = await client.file.findUnique({ where: { id: fileId } });
  if (!existingFile) {
    throw new BadRequestError(serviceMessages.file.fileNotFound());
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
  const updatedFileRecord = await client.file.update({
    where: { id: fileId },
    data: {
      bucket,
      file_name: fileName,
      original_name: file.name,
      size: file.size,
      type: file.mimetype,
      url: getS3FileUrl({ bucket, region, fileName }),
    },
    include,
  });

  return { fileRecord: updatedFileRecord };
}

export async function uploadMultipleFilesService({
  files,
  bucket = env.AWS_S3_BUCKET_NAME!,
  region = env.AWS_REGION!,
  tx,
}: {
  files: Array<{
    name: string;
    data: Buffer;
    mimetype: string;
    size: number;
  }>;
  bucket?: string;
  region?: string;
  tx?: Prisma.TransactionClient;
}) {
  if (!files || files.length === 0) {
    throw new BadRequestError(serviceMessages.file.noFilesProvided());
  }
  const client = tx || prisma;
  const results = [];
  for (const file of files) {
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${file.name}`;
    const params = {
      Bucket: bucket,
      Key: fileName,
      Body: file.data,
      ContentType: file.mimetype,
    };
    await s3Client.send(new PutObjectCommand(params));
    const fileRecord = await client.file.create({
      data: {
        bucket,
        file_name: fileName,
        original_name: file.name,
        size: file.size,
        type: file.mimetype,
        url: getS3FileUrl({ bucket, region, fileName }),
      },
      include,
    });
    results.push({ fileRecord });
  }
  return results;
}

export async function getFileService(fileId: string, tx?: Prisma.TransactionClient) {
  if (!fileId) {
    throw new BadRequestError(serviceMessages.file.noFileIdProvided());
  }
  const client = tx || prisma;
  const fileRecord = await client.file.findUnique({
    where: { id: fileId, bucket: { equals: AWS_S3_BUCKET_NAME } },
    include,
  });
  if (!fileRecord) {
    throw new BadRequestError(serviceMessages.file.fileNotFound());
  }
  return { fileRecord };
}

export type FileQuery = {
  id?: string;
  bucket?: string;
  file_name?: string;
  original_name?: string;
  type?: string;
  created_at_from?: Date;
  created_at_to?: Date;
  size_min?: number;
  size_max?: number;
  limit?: number;
};

export async function listFilesService(query: FileQuery = {}, tx?: Prisma.TransactionClient) {
  const where: Prisma.FileWhereInput = {
    bucket: { equals: AWS_S3_BUCKET_NAME },
  };
  if (query.id) {
    where.id = query.id;
  }
  if (query.bucket) {
    where.bucket = query.bucket;
  }
  if (query.file_name) {
    where.file_name = query.file_name;
  }
  if (query.original_name) {
    where.original_name = query.original_name;
  }
  if (query.type) {
    where.type = query.type;
  }
  if (query.created_at_from || query.created_at_to) {
    where.created_at = {};
    if (query.created_at_from) {
      where.created_at.gte = query.created_at_from;
    }
    if (query.created_at_to) {
      where.created_at.lte = query.created_at_to;
    }
  }
  if (query.size_min || query.size_max) {
    where.size = {};
    if (query.size_min) {
      where.size.gte = query.size_min;
    }
    if (query.size_max) {
      where.size.lte = query.size_max;
    }
  }
  const client = tx || prisma;
  const files = await client.file.findMany({
    where,
    take: query.limit || undefined,
    include,
    orderBy: {
      created_at: "desc",
    },
  });
  return files;
}

export async function deleteFileService(fileId: string, tx?: Prisma.TransactionClient) {
  if (!fileId) {
    throw new BadRequestError(serviceMessages.file.noFileIdProvided());
  }
  const client = tx || prisma;
  // Find the file record first
  const fileRecord = await client.file.findUnique({ where: { id: fileId } });
  if (!fileRecord) {
    throw new BadRequestError(serviceMessages.file.fileNotFound());
  }
  // Delete from S3
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: fileRecord.bucket,
      Key: fileRecord.file_name,
    })
  );
  // Delete from DB
  await client.file.delete({ where: { id: fileId } });
  return { fileRecord };
}
