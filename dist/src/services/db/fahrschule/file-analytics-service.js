import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
import prisma from "../../../prismaClient.js";
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});
export async function getBucketAnalyticsService() {
    const bucket = process.env.AWS_S3_BUCKET_NAME;
    // Fetch all files metadata from DB for analytics
    const files = await prisma.file.findMany();
    // Calculate total storage used
    const totalStorage = files.reduce((sum, file) => sum + file.size, 0);
    // Calculate storage by file type
    const storageByType = {};
    files.forEach((file) => {
        storageByType[file.type] = (storageByType[file.type] || 0) + file.size;
    });
    // Count files by type
    const countByType = {};
    files.forEach((file) => {
        countByType[file.type] = (countByType[file.type] || 0) + 1;
    });
    // Optionally, fetch S3 bucket object count and size for cross-check
    let s3TotalSize = 0;
    let s3ObjectCount = 0;
    let ContinuationToken = undefined;
    do {
        const resp = await s3Client.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken }));
        if (resp.Contents) {
            s3ObjectCount += resp.Contents.length;
            s3TotalSize += resp.Contents.reduce((sum, obj) => sum + (obj.Size || 0), 0);
        }
        ContinuationToken = resp.NextContinuationToken;
    } while (ContinuationToken);
    return {
        totalStorage,
        storageByType,
        countByType,
        s3ObjectCount,
        s3TotalSize,
    };
}
//# sourceMappingURL=file-analytics-service.js.map