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

    try {
      // Initialize system data first
      await initializeSystemData();

      // Then start cron jobs
      startAllJobs();
    } catch (error) {
      console.error("Failed to initialize system or start cron jobs:", error);
    }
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
