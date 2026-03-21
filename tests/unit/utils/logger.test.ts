import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";

import { logger } from "../../../src/utils/logger.js";

describe("logger", () => {
  let consoleLogSpy: ReturnType<typeof jest.spyOn>;
  let consoleWarnSpy: ReturnType<typeof jest.spyOn>;
  let consoleErrorSpy: ReturnType<typeof jest.spyOn>;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalLogLevel = process.env.LOG_LEVEL;

  beforeEach(() => {
    consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    consoleWarnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    process.env.NODE_ENV = originalNodeEnv;
    process.env.LOG_LEVEL = originalLogLevel || "";
  });

  // ==========================================================================
  // logger.debug tests
  // ==========================================================================
  describe("debug", () => {
    it("should log debug messages when LOG_LEVEL=debug", () => {
      process.env.LOG_LEVEL = "debug";

      logger.debug("Debug message");

      expect(consoleLogSpy).toHaveBeenCalled();
      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[DEBUG]");
      expect(logOutput).toContain("Debug message");
    });

    it("should NOT log debug messages without LOG_LEVEL=debug", () => {
      process.env.LOG_LEVEL = "";

      logger.debug("Test debug message");

      expect(consoleLogSpy).not.toHaveBeenCalled();
    });

    it("should log debug messages in test environment with LOG_LEVEL=debug", () => {
      process.env.NODE_ENV = "test";
      process.env.LOG_LEVEL = "debug";

      logger.debug("Test debug message");

      expect(consoleLogSpy).toHaveBeenCalled();
      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[DEBUG]");
    });

    it("should NOT log debug messages in production environment", () => {
      process.env.NODE_ENV = "production";

      logger.debug("Should not appear");

      expect(consoleLogSpy).not.toHaveBeenCalled();
    });

    it("should include data in debug log when provided", () => {
      process.env.LOG_LEVEL = "debug";

      logger.debug("Debug with data", { userId: "123", action: "test" });

      expect(consoleLogSpy).toHaveBeenCalled();
      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("userId");
      expect(logOutput).toContain("123");
      expect(logOutput).toContain("action");
      expect(logOutput).toContain("test");
    });

    it("should include timestamp in debug log", () => {
      process.env.LOG_LEVEL = "debug";

      logger.debug("Timestamp test");

      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      // ISO timestamp format check
      expect(logOutput).toMatch(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });

  // ==========================================================================
  // logger.info tests
  // ==========================================================================
  describe("info", () => {
    it("should log info messages", () => {
      logger.info("Info message");

      expect(consoleLogSpy).toHaveBeenCalled();
      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[INFO]");
      expect(logOutput).toContain("Info message");
    });

    it("should include data in info log when provided", () => {
      logger.info("Info with data", { count: 42, status: "active" });

      expect(consoleLogSpy).toHaveBeenCalled();
      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("count");
      expect(logOutput).toContain("42");
      expect(logOutput).toContain("status");
      expect(logOutput).toContain("active");
    });

    it("should log info messages in production environment", () => {
      process.env.NODE_ENV = "production";

      logger.info("Production info");

      expect(consoleLogSpy).toHaveBeenCalled();
      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("Production info");
    });

    it("should include timestamp in info log", () => {
      logger.info("Timestamp test");

      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toMatch(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it("should format data as pretty JSON", () => {
      logger.info("Formatted data", { nested: { key: "value" } });

      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      // Pretty printed JSON should have newlines
      expect(logOutput).toContain("\n");
      expect(logOutput).toContain("nested");
    });
  });

  // ==========================================================================
  // logger.warn tests
  // ==========================================================================
  describe("warn", () => {
    it("should log warning messages using console.warn", () => {
      logger.warn("Warning message");

      expect(consoleWarnSpy).toHaveBeenCalled();
      const logOutput = consoleWarnSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[WARN]");
      expect(logOutput).toContain("Warning message");
    });

    it("should include data in warning log when provided", () => {
      logger.warn("Warning with data", { threshold: 80, current: 95 });

      expect(consoleWarnSpy).toHaveBeenCalled();
      const logOutput = consoleWarnSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("threshold");
      expect(logOutput).toContain("80");
      expect(logOutput).toContain("current");
      expect(logOutput).toContain("95");
    });

    it("should include timestamp in warning log", () => {
      logger.warn("Timestamp warning");

      const logOutput = consoleWarnSpy.mock.calls[0][0] as string;
      expect(logOutput).toMatch(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });

  // ==========================================================================
  // logger.error tests
  // ==========================================================================
  describe("error", () => {
    it("should log error messages using console.error", () => {
      logger.error("Error message");

      expect(consoleErrorSpy).toHaveBeenCalled();
      const logOutput = consoleErrorSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[ERROR]");
      expect(logOutput).toContain("Error message");
    });

    it("should handle Error objects and include name, message, and stack", () => {
      const testError = new Error("Test error occurred");
      testError.name = "TestError";

      logger.error("An error occurred", testError);

      expect(consoleErrorSpy).toHaveBeenCalled();
      const logOutput = consoleErrorSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[ERROR]");
      expect(logOutput).toContain("An error occurred");
      expect(logOutput).toContain("TestError");
      expect(logOutput).toContain("Test error occurred");
      expect(logOutput).toContain("stack");
    });

    it("should handle plain object data instead of Error", () => {
      logger.error("Error with data", { code: "ERR001", details: "Something went wrong" });

      expect(consoleErrorSpy).toHaveBeenCalled();
      const logOutput = consoleErrorSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("ERR001");
      expect(logOutput).toContain("Something went wrong");
    });

    it("should handle error log without additional data", () => {
      logger.error("Simple error message");

      expect(consoleErrorSpy).toHaveBeenCalled();
      const logOutput = consoleErrorSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("[ERROR]");
      expect(logOutput).toContain("Simple error message");
    });

    it("should include timestamp in error log", () => {
      logger.error("Timestamp error");

      const logOutput = consoleErrorSpy.mock.calls[0][0] as string;
      expect(logOutput).toMatch(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it("should handle TypeError objects", () => {
      const typeError = new TypeError("Cannot read property of undefined");

      logger.error("Type error occurred", typeError);

      const logOutput = consoleErrorSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("TypeError");
      expect(logOutput).toContain("Cannot read property of undefined");
    });
  });

  // ==========================================================================
  // Log format consistency tests
  // ==========================================================================
  describe("log format consistency", () => {
    it("should use consistent format across all log levels", () => {
      process.env.LOG_LEVEL = "debug";

      logger.debug("Debug");
      logger.info("Info");
      logger.warn("Warning");
      logger.error("Error");

      // All logs should follow the pattern: [timestamp] [LEVEL] message
      const debugLog = consoleLogSpy.mock.calls[0][0] as string;
      const infoLog = consoleLogSpy.mock.calls[1][0] as string;
      const warnLog = consoleWarnSpy.mock.calls[0][0] as string;
      const errorLog = consoleErrorSpy.mock.calls[0][0] as string;

      const timestampPattern = /^\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

      expect(debugLog).toMatch(timestampPattern);
      expect(infoLog).toMatch(timestampPattern);
      expect(warnLog).toMatch(timestampPattern);
      expect(errorLog).toMatch(timestampPattern);
    });

    it("should handle complex nested data structures", () => {
      const complexData = {
        user: {
          id: "123",
          profile: {
            name: "Test User",
            settings: {
              notifications: true,
              theme: "dark",
            },
          },
        },
        metadata: {
          timestamp: new Date().toISOString(),
          version: "1.0.0",
        },
      };

      logger.info("Complex data log", complexData);

      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("user");
      expect(logOutput).toContain("profile");
      expect(logOutput).toContain("notifications");
      expect(logOutput).toContain("theme");
    });

    it("should handle empty data object", () => {
      logger.info("Empty data", {});

      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("{}");
    });

    it("should handle arrays in data", () => {
      logger.info("Array data", { items: [1, 2, 3], tags: ["a", "b", "c"] });

      const logOutput = consoleLogSpy.mock.calls[0][0] as string;
      expect(logOutput).toContain("items");
      expect(logOutput).toContain("1");
      expect(logOutput).toContain("tags");
      expect(logOutput).toContain("a");
    });
  });
});
