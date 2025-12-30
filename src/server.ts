// import module
import { createServer } from "./utils/server.js";
import { env } from "@/config/env.js";
import { startAllJobs, stopAllJobs } from "./jobs/index.js";
import { initializeSystemData } from "./utils/system-init.js";
import { logger } from "./utils/logger.js";

// Initialize module
const app = createServer();

const port = env.PORT || 8000;

if (process.env.NODE_ENV !== "test") {
  const server = app.listen(port, async () => {
    logger.info(`Server running and listening on port ${port}`);

    // Initialize system data first (non-blocking)
    initializeSystemData()
      .then(() => {
        logger.info("System initialization completed");
        // Start cron jobs after system initialization
        startAllJobs();
      })
      .catch(error => {
        logger.error("System initialization failed, but server will continue", error);
        // Still start cron jobs even if system initialization fails
        try {
          startAllJobs();
        } catch (jobError) {
          logger.error("Failed to start cron jobs", jobError as Error);
        }
      });
  });

  // Graceful shutdown
  process.on("SIGTERM", () => {
    // Stop cron jobs
    try {
      stopAllJobs();
    } catch (error) {
      logger.error("Error stopping cron jobs", error as Error);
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
      logger.error("Error stopping cron jobs", error as Error);
    }

    // Close server
    server.close(() => {
      process.exit(0);
    });
  });
}
