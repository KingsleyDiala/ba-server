// import module
import { createServer } from "./utils/server.js";
import { env } from "@/config/env.js";
import { startAllJobs, stopAllJobs } from "./jobs/index.js";
import { initializeSystemData } from "./utils/system-init.js";

// Initialize module
const app = createServer();

const port = env.PORT || 8000;

if (process.env.NODE_ENV !== "test") {
  const server = app.listen(port, async () => {
    console.log(`Server running and listening on port ${port}!`);

    // Initialize system data first (non-blocking)
    initializeSystemData()
      .then(() => {
        console.log(`[${new Date().toISOString()}] System initialization completed`);
        // Start cron jobs after system initialization
        startAllJobs();
      })
      .catch(error => {
        console.error(
          `[${new Date().toISOString()}] System initialization failed, but server will continue:`,
          error
        );
        // Still start cron jobs even if system initialization fails
        try {
          startAllJobs();
        } catch (jobError) {
          console.error(`[${new Date().toISOString()}] Failed to start cron jobs:`, jobError);
        }
      });
  });

  // Graceful shutdown
  process.on("SIGTERM", () => {
    // Stop cron jobs
    try {
      stopAllJobs();
    } catch (error) {
      console.error("Error stopping cron jobs:", error);
    }

    // Close server
    server.close(() => {
      process.exit(0);
    });
  });

  process.on("SIGINT", () => {
    // Stop cron jobs
    try {
      stopAllJobs();
    } catch (error) {
      console.error("Error stopping cron jobs:", error);
    }

    // Close server
    server.close(() => {
      process.exit(0);
    });
  });
}
