import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
import prisma from "../../../prismaClient.js";
import { env } from "../../../config/env.js";
const s3Client = new S3Client({
    region: env.AWS_REGION,
    credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
});
export async function getBucketAnalyticsService(tx) {
    const bucket = env.AWS_S3_BUCKET_NAME;
    const client = tx || prisma;
    // Fetch all files metadata from DB for analytics
    // Calculate total storage used
    const totalStorage = await client.file
        .aggregate({
        _sum: {
            size: true,
        },
    })
        .then((result) => result._sum.size || 0);
    // Calculate storage by file type and count files by type
    const storageAndCountByType = await client.file.groupBy({
        by: ["type"],
        _sum: {
            size: true,
        },
        _count: {
            type: true,
        },
    });
    const storageByType = {};
    const countByType = {};
    storageAndCountByType.forEach((entry) => {
        storageByType[entry.type] = entry._sum.size || 0;
        countByType[entry.type] = entry._count.type || 0;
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