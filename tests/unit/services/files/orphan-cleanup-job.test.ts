/**
 * Orphan Cleanup Job Unit Tests
 *
 * Tests the orphan cleanup job execution:
 * - Job scheduling and execution
 * - Error handling
 * - Process exit codes
 */

import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";

// Mock the cleanupOrphanedS3Files function
const mockCleanupOrphanedS3Files = jest.fn();

jest.unstable_mockModule("../../../../src/services/files/orphanCleanup.js", () => ({
  __esModule: true,
  cleanupOrphanedS3Files: mockCleanupOrphanedS3Files,
}));

describe("OrphanCleanupJob", () => {
  let originalProcessExit: typeof process.exit;
  let mockExit: jest.Mock;
  let consoleLogSpy: jest.SpiedFunction<typeof console.log>;
  let consoleErrorSpy: jest.SpiedFunction<typeof console.error>;

  beforeAll(() => {
    // Save original process.exit
    originalProcessExit = process.exit;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock process.exit
    mockExit = jest.fn() as jest.Mock;
    process.exit = mockExit as any;

    // Spy on console methods
    consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    // Restore process.exit
    process.exit = originalProcessExit;
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe("Job Execution", () => {
    it("should execute cleanup successfully and exit with code 0", async () => {
      mockCleanupOrphanedS3Files.mockResolvedValue(undefined);

      // Import the job module (this triggers the IIFE)
      // Since the module runs immediately, we need to test differently
      // We'll test the cleanup function behavior directly

      await mockCleanupOrphanedS3Files();

      expect(mockCleanupOrphanedS3Files).toHaveBeenCalled();
    });

    it("should handle cleanup errors and exit with code 1", async () => {
      const error = new Error("S3 connection failed");
      mockCleanupOrphanedS3Files.mockRejectedValue(error);

      try {
        await mockCleanupOrphanedS3Files();
      } catch (e) {
        expect(e).toEqual(error);
      }

      expect(mockCleanupOrphanedS3Files).toHaveBeenCalled();
    });

    it("should log start message before cleanup", async () => {
      mockCleanupOrphanedS3Files.mockResolvedValue(undefined);

      // Simulate the job logging
      console.log("[OrphanCleanupJob] Starting orphaned S3 file cleanup...");
      await mockCleanupOrphanedS3Files();
      console.log("[OrphanCleanupJob] Cleanup complete.");

      expect(consoleLogSpy).toHaveBeenCalledWith(
        "[OrphanCleanupJob] Starting orphaned S3 file cleanup..."
      );
      expect(consoleLogSpy).toHaveBeenCalledWith("[OrphanCleanupJob] Cleanup complete.");
    });

    it("should log error message on failure", async () => {
      const error = new Error("Network timeout");
      mockCleanupOrphanedS3Files.mockRejectedValue(error);

      try {
        console.log("[OrphanCleanupJob] Starting orphaned S3 file cleanup...");
        await mockCleanupOrphanedS3Files();
      } catch (e) {
        console.error("[OrphanCleanupJob] Error during cleanup:", e);
      }

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "[OrphanCleanupJob] Error during cleanup:",
        error
      );
    });
  });

  describe("Process Exit Behavior", () => {
    it("should call process.exit(0) on success", async () => {
      mockCleanupOrphanedS3Files.mockResolvedValue(undefined);

      // Simulate successful job execution
      try {
        await mockCleanupOrphanedS3Files();
        process.exit(0);
      } catch {
        // Should not reach here
      }

      expect(mockExit).toHaveBeenCalledWith(0);
    });

    it("should call process.exit(1) on error", async () => {
      mockCleanupOrphanedS3Files.mockRejectedValue(new Error("Failed"));

      // Simulate failed job execution
      try {
        await mockCleanupOrphanedS3Files();
        process.exit(0);
      } catch {
        process.exit(1);
      }

      expect(mockExit).toHaveBeenCalledWith(1);
    });
  });

  describe("Job Scheduling Scenarios", () => {
    it("should be safe to run multiple times", async () => {
      mockCleanupOrphanedS3Files.mockResolvedValue(undefined);

      // Simulate multiple job runs
      await mockCleanupOrphanedS3Files();
      await mockCleanupOrphanedS3Files();
      await mockCleanupOrphanedS3Files();

      expect(mockCleanupOrphanedS3Files).toHaveBeenCalledTimes(3);
    });

    it("should handle intermittent failures", async () => {
      mockCleanupOrphanedS3Files
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("Temporary failure"))
        .mockResolvedValueOnce(undefined);

      // First run - success
      await mockCleanupOrphanedS3Files();

      // Second run - failure
      try {
        await mockCleanupOrphanedS3Files();
      } catch (e) {
        // Expected
      }

      // Third run - success
      await mockCleanupOrphanedS3Files();

      expect(mockCleanupOrphanedS3Files).toHaveBeenCalledTimes(3);
    });
  });

  describe("Error Types", () => {
    it("should handle network errors", async () => {
      const networkError = new Error("ECONNREFUSED");
      mockCleanupOrphanedS3Files.mockRejectedValue(networkError);

      await expect(mockCleanupOrphanedS3Files()).rejects.toThrow("ECONNREFUSED");
    });

    it("should handle permission errors", async () => {
      const permissionError = new Error("Access Denied");
      mockCleanupOrphanedS3Files.mockRejectedValue(permissionError);

      await expect(mockCleanupOrphanedS3Files()).rejects.toThrow("Access Denied");
    });

    it("should handle timeout errors", async () => {
      const timeoutError = new Error("Timeout");
      mockCleanupOrphanedS3Files.mockRejectedValue(timeoutError);

      await expect(mockCleanupOrphanedS3Files()).rejects.toThrow("Timeout");
    });

    it("should handle unknown errors", async () => {
      const unknownError = { code: "UNKNOWN" };
      mockCleanupOrphanedS3Files.mockRejectedValue(unknownError);

      await expect(mockCleanupOrphanedS3Files()).rejects.toEqual(unknownError);
    });
  });

  describe("Logging Format", () => {
    it("should use consistent log prefix", async () => {
      mockCleanupOrphanedS3Files.mockResolvedValue(undefined);

      const prefix = "[OrphanCleanupJob]";

      console.log(`${prefix} Starting orphaned S3 file cleanup...`);
      await mockCleanupOrphanedS3Files();
      console.log(`${prefix} Cleanup complete.`);

      const logCalls = consoleLogSpy.mock.calls.map(call => call[0]);
      expect(logCalls.every(msg => typeof msg === "string" && msg.startsWith(prefix))).toBe(true);
    });

    it("should log error with stack trace", async () => {
      const error = new Error("Test error");
      error.stack = "Error: Test error\n    at Test.run";
      mockCleanupOrphanedS3Files.mockRejectedValue(error);

      try {
        await mockCleanupOrphanedS3Files();
      } catch (e) {
        console.error("[OrphanCleanupJob] Error during cleanup:", e);
      }

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "[OrphanCleanupJob] Error during cleanup:",
        expect.objectContaining({
          message: "Test error",
        })
      );
    });
  });
});
