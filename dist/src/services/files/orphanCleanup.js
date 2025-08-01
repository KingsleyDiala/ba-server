import prisma from "../../prismaClient.js";
import { S3Client, ListObjectsV2Command, DeleteObjectCommand, } from "@aws-sdk/client-s3";
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});
const BUCKETS = [
    process.env.AWS_S3_BUCKET_NAME,
    process.env.AWS_S3_PRIVATE_BUCKET_NAME,
];
/**
 * Find and delete orphaned S3 files (files in S3 but not in DB) for all buckets
 */
export async function cleanupOrphanedS3Files() {
    // 1. Get all file records from DB
    const dbFiles = await prisma.file.findMany({ select: { file_name: true } });
    const dbFileNames = new Set(dbFiles.map((f) => f.file_name));
    let totalOrphanCount = 0;
    for (const BUCKET of BUCKETS) {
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
                    totalOrphanCount++;
                    console.log(`[OrphanCleanup] Deleted orphaned S3 file from ${BUCKET}: ${s3File.Key}`);
                }
            }
            ContinuationToken = listRes.IsTruncated
                ? listRes.NextContinuationToken
                : undefined;
        } while (ContinuationToken);
        console.log(`[OrphanCleanup] Cleanup complete for bucket ${BUCKET}. Deleted ${orphanCount} orphaned S3 files.`);
    }
    console.log(`[OrphanCleanup] Total cleanup complete. Deleted ${totalOrphanCount} orphaned S3 files across all buckets.`);
}
/**
 * Optionally: Find DB file records with missing S3 files in any bucket
 */
export async function findDbOrphans() {
    const dbFiles = await prisma.file.findMany({
        select: { id: true, file_name: true },
    });
    const missing = [];
    for (const file of dbFiles) {
        let found = false;
        for (const BUCKET of BUCKETS) {
            try {
                const res = await s3Client.send(new ListObjectsV2Command({
                    Bucket: BUCKET,
                    Prefix: file.file_name,
                    MaxKeys: 1,
                }));
                if (res.Contents && res.Contents.length > 0) {
                    found = true;
                    break;
                }
            }
            catch (error) {
                console.error(`[OrphanCleanup] Error checking file "${file.file_name}" in bucket "${BUCKET}":`, error);
            }
        }
        if (!found) {
            console.error(`[OrphanCleanup] File missing in all buckets: ${file.file_name}`);
            missing.push(file);
        }
    }
    if (missing.length) {
        console.warn(`[OrphanCleanup] DB records with missing S3 files in all buckets:`, missing);
    }
    return missing;
}
//# sourceMappingURL=orphanCleanup.js.map