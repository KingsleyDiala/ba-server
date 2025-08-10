// import module
import { createServer } from "./utils/server.js";
import { env } from "./config/env.js";
import { startAllJobs, stopAllJobs } from "./jobs/index.js";
import { initializeSystemData } from "./utils/system-init.js";
// Initialize module
const app = createServer();
const port = env.PORT || 8000;
if (process.env.NODE_ENV !== "test") {
    const server = app.listen(port, async () => {
        console.log(`Server running and listening on port ${port}!`);
        try {
            // Initialize system data first
            await initializeSystemData();
            // Then start cron jobs
            startAllJobs();
        }
        catch (error) {
            console.error("Failed to initialize system or start cron jobs:", error);
        }
    });
    // Graceful shutdown
    process.on("SIGTERM", () => {
        console.log("SIGTERM received, shutting down gracefully...");
        // Stop cron jobs
        try {
            stopAllJobs();
        }
        catch (error) {
            console.error("Error stopping cron jobs:", error);
        }
        // Close server
        server.close(() => {
            console.log("Server closed");
            process.exit(0);
        });
    });
    process.on("SIGINT", () => {
        console.log("SIGINT received, shutting down gracefully...");
        // Stop cron jobs
        try {
            stopAllJobs();
        }
        catch (error) {
            console.error("Error stopping cron jobs:", error);
        }
        // Close server
        server.close(() => {
            console.log("Server closed");
            process.exit(0);
        });
    });
}
//# sourceMappingURL=server.js.map