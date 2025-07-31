import prisma from "../../prismaClient.js";
import { S3Client, ListObjectsV2Command, DeleteObjectCommand, } from "@aws-sdk/client-s3";
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});
const BUCKET = process.env.AWS_S3_BUCKET_NAME;
/**
 * Find and delete orphaned S3 files (files in S3 but not in DB)
 */
export async function cleanupOrphanedS3Files() {
    // 1. Get all file records from DB
    const dbFiles = await prisma.file.findMany({ select: { file_name: true } });
    const dbFileNames = new Set(dbFiles.map((f) => f.file_name));
    // 2. List all objects in S3 bucket
    let ContinuationToken = undefined;
    let orphanCount = 0;
    do {
        const listParams = { Bucket: BUCKET, ContinuationToken };
        const listRes = await s3Client.send(new ListObjectsV2Command(listParams));
        const s3Files = listRes.Contents || [];
        for (const s3File of s3Files) {
            if (s3File.Key && !dbFileNames.has(s3File.Key)) {
                // Orphaned file: delete from S3
                await s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: s3File.Key }));
                orphanCount++;
                console.log(`[OrphanCleanup] Deleted orphaned S3 file: ${s3File.Key}`);
            }
        }
        ContinuationToken = listRes.IsTruncated
            ? listRes.NextContinuationToken
            : undefined;
    } while (ContinuationToken);
    console.log(`[OrphanCleanup] Cleanup complete. Deleted ${orphanCount} orphaned S3 files.`);
}
/**
 * Optionally: Find DB file records with missing S3 files
 */
export async function findDbOrphans() {
    const dbFiles = await prisma.file.findMany({
        select: { id: true, file_name: true },
    });
    const missing = [];
    for (const file of dbFiles) {
        try {
            await s3Client.send(new ListObjectsV2Command({
                Bucket: BUCKET,
                Prefix: file.file_name,
                MaxKeys: 1,
            }));
        }
        catch {
            missing.push(file);
        }
    }
    if (missing.length) {
        console.warn(`[OrphanCleanup] DB records with missing S3 files:`, missing);
    }
    return missing;
}
//# sourceMappingURL=orphanCleanup.js.map