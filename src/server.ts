// import module
import { createServer } from "./utils/server.js";
import { env } from "@/config/env.js";
import { startAllJobs, stopAllJobs } from "./jobs/index.js";
import { initializeSystemData } from "./utils/system-init.js";
import { logger } from "./utils/logger.js";
import {
  startIdleForAllAccounts,
  stopIdleForAllAccounts,
} from "./services/email/imap-idle-service.js";

// Initialize module
const app = createServer();

const port = env.PORT || 8000;

if (process.env.NODE_ENV !== "test") {
  const server = app.listen(port, async () => {
    logger.info(`Server running and listening on port ${port}`);
    logger.info(`API Docs: http://localhost:${port}/api-docs`);

    // Initialize system data first (non-blocking)
    initializeSystemData()
      .then(() => {
        logger.info("System initialization completed");
        // Start cron jobs after system initialization
        startAllJobs();
        // Start IMAP IDLE for all active email accounts
        startIdleForAllAccounts().catch(error => {
          logger.error("Failed to start IMAP IDLE connections", error as Error);
        });
      })
      .catch(error => {
        logger.error("System initialization failed, but server will continue", error);
        // Still start cron jobs even if system initialization fails
        try {
          startAllJobs();
          // Start IMAP IDLE even if system initialization fails
          startIdleForAllAccounts().catch(idleError => {
            logger.error("Failed to start IMAP IDLE connections", idleError as Error);
          });
        } catch (jobError) {
          logger.error("Failed to start cron jobs", jobError as Error);
        }
      });
  });

  // Graceful shutdown
  function gracefulShutdown(signal: string) {
    logger.info(`${signal} received. Shutting down gracefully...`);

    // Force exit after 10 seconds if graceful shutdown hangs
    const shutdownTimeout = setTimeout(() => {
      logger.error("Forced shutdown after timeout");
      process.exit(1);
    }, 10_000);
    shutdownTimeout.unref();

    // Stop cron jobs synchronously
    try {
      stopAllJobs();
    } catch (error) {
      logger.error("Error stopping cron jobs", error as Error);
    }

    // Stop IMAP IDLE connections (async) then close server
    stopIdleForAllAccounts()
      .catch(error => logger.error("Error stopping IMAP IDLE connections", error as Error))
      .finally(() => {
        server.close(() => {
          logger.info("Server closed");
          process.exit(0);
        });
      });
  }

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
}
