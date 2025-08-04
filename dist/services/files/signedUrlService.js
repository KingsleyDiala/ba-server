import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import prisma from "../../prismaClient.js";
import { NotFoundError } from "../../middleware/appError.js";
import { env } from "../../config/env.js";
const s3Client = new S3Client({
    region: env.AWS_REGION,
    credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
});
export async function getFileSignedUrl(fileId, expiresInSeconds = 60) {
    // Get file record from DB
    const fileRecord = await prisma.file.findUnique({ where: { id: fileId } });
    if (!fileRecord)
        throw new NotFoundError("File not found");
    const bucket = fileRecord.bucket;
    const key = fileRecord.file_name;
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    const url = await getSignedUrl(s3Client, command, {
        expiresIn: expiresInSeconds,
    });
    return url;
}
//# sourceMappingURL=signedUrlService.js.map