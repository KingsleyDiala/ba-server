import { cleanupOrphanedS3Files } from "./orphanCleanup.js";
(async () => {
    try {
        console.log("[OrphanCleanupJob] Starting orphaned S3 file cleanup...");
        await cleanupOrphanedS3Files();
        console.log("[OrphanCleanupJob] Cleanup complete.");
        process.exit(0);
    }
    catch (error) {
        console.error("[OrphanCleanupJob] Error during cleanup:", error);
        process.exit(1);
    }
})();
//# sourceMappingURL=orphanCleanupJob.js.map