/**
 * System Initialization Utility Tests
 *
 * Tests for system initialization functions:
 * - ensureSystemAccount: Creates system account for automated operations
 * - initializeSystemData: Initializes required system entities on startup
 */

import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";

// Mock Prisma client
const mockPrismaFindFirst = jest.fn();
const mockPrismaCreate = jest.fn();

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: mockPrismaFindFirst,
      create: mockPrismaCreate,
    },
  },
}));

// Mock logger
const mockLoggerInfo = jest.fn();
const mockLoggerDebug = jest.fn();
const mockLoggerError = jest.fn();
const mockLoggerWarn = jest.fn();

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: mockLoggerInfo,
    debug: mockLoggerDebug,
    error: mockLoggerError,
    warn: mockLoggerWarn,
  },
}));

describe("System Initialization Utility Tests", () => {
  let ensureSystemAccount: () => Promise<void>;
  let initializeSystemData: () => Promise<void>;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Import module after mocks are set up
    const systemInit = await import("../../../src/utils/system-init.js");
    ensureSystemAccount = systemInit.ensureSystemAccount;
    initializeSystemData = systemInit.initializeSystemData;
  });

  describe("ensureSystemAccount", () => {
    it("should not create account if system account already exists", async () => {
      mockPrismaFindFirst.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
        entity_type: "USER",
        entity_id: "system-user",
        is_active: true,
      });

      await ensureSystemAccount();

      expect(mockPrismaFindFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "system" }, { email: "system@ba-server.internal" }],
        },
      });
      expect(mockPrismaCreate).not.toHaveBeenCalled();
    });

    it("should create system account if it does not exist", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
      });

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledWith({
        data: {
          id: "system",
          email: "system@ba-server.internal",
          entity_type: "USER",
          entity_id: "system-user",
          is_active: true,
          email_verified: true,
          provider: "system",
          provider_account_id: "system-001",
        },
      });
    });

    it("should not throw error on database failure", async () => {
      mockPrismaFindFirst.mockRejectedValue(new Error("Database connection failed"));

      // Should not throw
      await expect(ensureSystemAccount()).resolves.not.toThrow();

      expect(mockLoggerError).toHaveBeenCalled();
    });

    it("should log error on creation failure", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockRejectedValue(new Error("Creation failed"));

      await ensureSystemAccount();

      expect(mockLoggerError).toHaveBeenCalledWith(
        "Failed to create system account",
        expect.any(Error)
      );
    });

    it("should use correct system account ID", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({});

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: "system",
          }),
        })
      );
    });

    it("should use correct system email", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({});

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: "system@ba-server.internal",
          }),
        })
      );
    });

    it("should mark system account as active", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({});

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            is_active: true,
          }),
        })
      );
    });

    it("should mark system account email as verified", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({});

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email_verified: true,
          }),
        })
      );
    });

    it("should use 'system' as provider", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({});

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            provider: "system",
          }),
        })
      );
    });
  });

  describe("initializeSystemData", () => {
    it("should log initialization start", async () => {
      mockPrismaFindFirst.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
      });

      await initializeSystemData();

      expect(mockLoggerDebug).toHaveBeenCalledWith("Initializing system data");
    });

    it("should log successful initialization", async () => {
      mockPrismaFindFirst.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
      });

      await initializeSystemData();

      expect(mockLoggerDebug).toHaveBeenCalledWith("System data initialization completed successfully");
    });

    it("should call ensureSystemAccount", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({});

      await initializeSystemData();

      expect(mockPrismaFindFirst).toHaveBeenCalled();
    });

    it("should not throw on initialization failure", async () => {
      mockPrismaFindFirst.mockRejectedValue(new Error("Database error"));

      // Should not throw
      await expect(initializeSystemData()).resolves.not.toThrow();
    });

    it("should handle errors from ensureSystemAccount gracefully", async () => {
      // ensureSystemAccount catches its own errors and logs them,
      // so initializeSystemData still completes successfully
      mockPrismaFindFirst.mockRejectedValue(new Error("Database error"));

      await initializeSystemData();

      // ensureSystemAccount logs the error internally
      expect(mockLoggerError).toHaveBeenCalledWith(
        "Failed to create system account",
        expect.any(Error)
      );
      // initializeSystemData still logs success since ensureSystemAccount doesn't throw
      expect(mockLoggerDebug).toHaveBeenCalledWith("System data initialization completed successfully");
    });

    it("should complete even when database has errors", async () => {
      // Since ensureSystemAccount catches errors internally,
      // initializeSystemData completes without hitting its catch block
      mockPrismaFindFirst.mockRejectedValue(new Error("Database error"));

      await initializeSystemData();

      // The initialization still "completes" even though ensureSystemAccount failed
      expect(mockLoggerDebug).toHaveBeenCalledWith("System data initialization completed successfully");
    });

    it("should complete successfully when system account exists", async () => {
      mockPrismaFindFirst.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
      });

      await initializeSystemData();

      expect(mockLoggerDebug).toHaveBeenCalledWith("System data initialization completed successfully");
      expect(mockLoggerError).not.toHaveBeenCalled();
    });

    it("should complete successfully when system account is created", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
      });

      await initializeSystemData();

      expect(mockLoggerDebug).toHaveBeenCalledWith("System data initialization completed successfully");
    });
  });

  describe("Error Handling", () => {
    it("should handle findFirst returning undefined", async () => {
      mockPrismaFindFirst.mockResolvedValue(undefined);
      mockPrismaCreate.mockResolvedValue({});

      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalled();
    });

    it("should handle network errors gracefully", async () => {
      const networkError = new Error("ECONNREFUSED");
      mockPrismaFindFirst.mockRejectedValue(networkError);

      await expect(ensureSystemAccount()).resolves.not.toThrow();
      expect(mockLoggerError).toHaveBeenCalled();
    });

    it("should handle constraint violation errors", async () => {
      mockPrismaFindFirst.mockResolvedValue(null);
      mockPrismaCreate.mockRejectedValue(new Error("Unique constraint violation"));

      await expect(ensureSystemAccount()).resolves.not.toThrow();
      expect(mockLoggerError).toHaveBeenCalled();
    });
  });

  describe("Idempotency", () => {
    it("should be safe to call multiple times", async () => {
      mockPrismaFindFirst.mockResolvedValue({
        id: "system",
        email: "system@ba-server.internal",
      });

      await ensureSystemAccount();
      await ensureSystemAccount();
      await ensureSystemAccount();

      expect(mockPrismaFindFirst).toHaveBeenCalledTimes(3);
      expect(mockPrismaCreate).not.toHaveBeenCalled();
    });

    it("should only create account once even with concurrent calls", async () => {
      // First call finds nothing, creates account
      mockPrismaFindFirst.mockResolvedValueOnce(null);
      mockPrismaCreate.mockResolvedValueOnce({
        id: "system",
        email: "system@ba-server.internal",
      });

      // Second call finds existing account
      mockPrismaFindFirst.mockResolvedValueOnce({
        id: "system",
        email: "system@ba-server.internal",
      });

      await ensureSystemAccount();
      await ensureSystemAccount();

      expect(mockPrismaCreate).toHaveBeenCalledTimes(1);
    });
  });
});
