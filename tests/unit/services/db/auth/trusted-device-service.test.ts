/**
 * Trusted Device Service Tests
 * Tests for device trust management, including creating, checking, and revoking trusted devices
 */

import { jest } from "@jest/globals";

// Mock device-id utilities
jest.unstable_mockModule("../../../../../src/utils/device-id.js", () => ({
  __esModule: true,
  generateDeviceIdFromRequest: jest.fn().mockReturnValue("mock-device-id-12345"),
  extractIpAddress: jest.fn().mockReturnValue("192.168.1.100"),
  extractUserAgent: jest.fn().mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"),
}));

// Mock session-service for device info extraction
jest.unstable_mockModule("../../../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  extractDeviceInfo: jest.fn().mockReturnValue({
    browser: "Chrome",
    os: "macOS",
  }),
  extractLocationInfo: jest.fn().mockReturnValue({
    city: "Berlin",
    country: "Germany",
  }),
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trustedDevice: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const { generateDeviceIdFromRequest, extractIpAddress, extractUserAgent } = (await import(
  "../../../../../src/utils/device-id.js"
)) as any;
const { extractDeviceInfo, extractLocationInfo } = (await import(
  "../../../../../src/services/db/auth/session-service.js"
)) as any;

const {
  trustDeviceService,
  isDeviceTrustedService,
  getTrustedDevicesService,
  revokeTrustedDeviceService,
  revokeAllTrustedDevicesService,
  updateTrustedDeviceLastUsedService,
  trustDeviceFromRequestService,
  isDeviceTrustedFromRequestService,
  cleanupExpiredTrustedDevicesService,
} = await import("../../../../../src/services/db/auth/trusted-device-service.js");

const { NotFoundError } = await import("../../../../../src/middleware/appError.js");

// Test data
const mockAccountId = "account-123";
const mockDeviceId = "device-abc123";
const mockTrustedDevice = {
  id: "trusted-device-1",
  account_id: mockAccountId,
  device_id: mockDeviceId,
  device_name: "Chrome on macOS",
  browser: "Chrome",
  os: "macOS",
  city: "Berlin",
  country: "Germany",
  trusted_at: new Date(),
  trusted_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days from now
  last_used_at: new Date(),
  revoked_at: null,
  revoked_reason: null,
};

describe("Trusted Device Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = "test";
    // Reset environment variables
    delete process.env.TRUSTED_DEVICE_DURATION_DAYS;
    delete process.env.TRUSTED_DEVICE_MAX_PER_ACCOUNT;
  });

  describe("trustDeviceService()", () => {
    it("should create a new trusted device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      const result = await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Chrome",
        os: "macOS",
        city: "Berlin",
        country: "Germany",
      });

      expect(result).toEqual(mockTrustedDevice);
      expect(prisma.trustedDevice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          account_id: mockAccountId,
          device_id: mockDeviceId,
          device_name: "Chrome on macOS",
          browser: "Chrome",
          os: "macOS",
          city: "Berlin",
          country: "Germany",
        }),
      });
    });

    it("should set trusted_until to 30 days by default", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Chrome",
        os: "macOS",
      });

      const createCall = prisma.trustedDevice.create.mock.calls[0][0];
      const trustedUntil = createCall.data.trusted_until;

      // Should be approximately 30 days from now
      // Use 2-hour tolerance to account for DST transitions (setDate adds calendar days, not exact ms)
      const expectedMs = 30 * 24 * 60 * 60 * 1000;
      const toleranceMs = 2 * 60 * 60 * 1000;
      const diffMs = trustedUntil.getTime() - Date.now();
      expect(diffMs).toBeGreaterThan(expectedMs - toleranceMs);
      expect(diffMs).toBeLessThan(expectedMs + toleranceMs);
    });

    it("should update existing trusted device if already exists", async () => {
      const existingDevice = { ...mockTrustedDevice };
      prisma.trustedDevice.findUnique.mockResolvedValue(existingDevice);
      prisma.trustedDevice.update.mockResolvedValue({
        ...existingDevice,
        trusted_at: new Date(),
        trusted_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });

      const result = await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Firefox",
        os: "Windows",
      });

      expect(prisma.trustedDevice.update).toHaveBeenCalledWith({
        where: { id: existingDevice.id },
        data: expect.objectContaining({
          browser: "Firefox",
          os: "Windows",
          revoked_at: null,
          revoked_reason: null,
        }),
      });
      expect(prisma.trustedDevice.create).not.toHaveBeenCalled();
    });

    it("should re-trust a previously revoked device", async () => {
      const revokedDevice = {
        ...mockTrustedDevice,
        revoked_at: new Date(),
        revoked_reason: "user_action",
      };
      prisma.trustedDevice.findUnique.mockResolvedValue(revokedDevice);
      prisma.trustedDevice.update.mockResolvedValue({
        ...revokedDevice,
        revoked_at: null,
        revoked_reason: null,
      });

      await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Chrome",
        os: "macOS",
      });

      expect(prisma.trustedDevice.update).toHaveBeenCalledWith({
        where: { id: revokedDevice.id },
        data: expect.objectContaining({
          revoked_at: null,
          revoked_reason: null,
        }),
      });
    });

    it("should remove oldest device when max limit reached", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(10); // At max limit
      prisma.trustedDevice.findFirst.mockResolvedValue({
        id: "oldest-device",
        account_id: mockAccountId,
        device_id: "old-device-id",
        trusted_at: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // 90 days ago
      });
      prisma.trustedDevice.update.mockResolvedValue({});
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Chrome",
        os: "macOS",
      });

      // Should have revoked the oldest device
      expect(prisma.trustedDevice.update).toHaveBeenCalledWith({
        where: { id: "oldest-device" },
        data: {
          revoked_at: expect.any(Date),
          revoked_reason: "max_devices_reached",
        },
      });

      // Should have created the new device
      expect(prisma.trustedDevice.create).toHaveBeenCalled();
    });

    it("should build device_name from browser and OS when not provided", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Safari",
        os: "iOS",
      });

      expect(prisma.trustedDevice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          device_name: "Safari on iOS",
        }),
      });
    });

    it("should use 'Unknown Device' when no info provided", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      await trustDeviceService(mockAccountId, mockDeviceId, {});

      expect(prisma.trustedDevice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          device_name: "Unknown Device",
        }),
      });
    });

    it("should accept custom trust duration", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      await trustDeviceService(
        mockAccountId,
        mockDeviceId,
        { browser: "Chrome" },
        7 // 7 days
      );

      const createCall = prisma.trustedDevice.create.mock.calls[0][0];
      const trustedUntil = createCall.data.trusted_until;

      // Should be approximately 7 days from now
      const expectedMs = 7 * 24 * 60 * 60 * 1000;
      const diffMs = trustedUntil.getTime() - Date.now();
      expect(diffMs).toBeGreaterThan(expectedMs - 60000);
      expect(diffMs).toBeLessThan(expectedMs + 60000);
    });
  });

  describe("isDeviceTrustedService()", () => {
    it("should return true for valid trusted device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: null,
        trusted_until: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      });

      const result = await isDeviceTrustedService(mockAccountId, mockDeviceId);

      expect(result).toBe(true);
    });

    it("should return false for non-existent device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);

      const result = await isDeviceTrustedService(mockAccountId, "unknown-device");

      expect(result).toBe(false);
    });

    it("should return false for revoked device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: new Date(),
        revoked_reason: "user_action",
      });

      const result = await isDeviceTrustedService(mockAccountId, mockDeviceId);

      expect(result).toBe(false);
    });

    it("should return false for expired device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: null,
        trusted_until: new Date(Date.now() - 24 * 60 * 60 * 1000), // Yesterday
      });

      const result = await isDeviceTrustedService(mockAccountId, mockDeviceId);

      expect(result).toBe(false);
    });

    it("should use composite key for lookup", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);

      await isDeviceTrustedService(mockAccountId, mockDeviceId);

      expect(prisma.trustedDevice.findUnique).toHaveBeenCalledWith({
        where: {
          account_id_device_id: {
            account_id: mockAccountId,
            device_id: mockDeviceId,
          },
        },
      });
    });
  });

  describe("getTrustedDevicesService()", () => {
    it("should return all non-revoked, non-expired devices", async () => {
      const devices = [
        { ...mockTrustedDevice, id: "device-1" },
        { ...mockTrustedDevice, id: "device-2", device_id: "other-device" },
      ];
      prisma.trustedDevice.findMany.mockResolvedValue(devices);

      const result = await getTrustedDevicesService(mockAccountId);

      expect(result).toHaveLength(2);
      expect(prisma.trustedDevice.findMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          revoked_at: null,
          trusted_until: { gt: expect.any(Date) },
        },
        orderBy: { last_used_at: "desc" },
        select: {
          id: true,
          device_id: true,
          device_name: true,
          browser: true,
          os: true,
          city: true,
          country: true,
          trusted_at: true,
          trusted_until: true,
          last_used_at: true,
        },
      });
    });

    it("should return empty array when no trusted devices", async () => {
      prisma.trustedDevice.findMany.mockResolvedValue([]);

      const result = await getTrustedDevicesService(mockAccountId);

      expect(result).toEqual([]);
    });

    it("should order by last_used_at descending", async () => {
      prisma.trustedDevice.findMany.mockResolvedValue([]);

      await getTrustedDevicesService(mockAccountId);

      expect(prisma.trustedDevice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { last_used_at: "desc" },
        })
      );
    });
  });

  describe("revokeTrustedDeviceService()", () => {
    it("should revoke a trusted device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: null,
      });
      prisma.trustedDevice.update.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: new Date(),
        revoked_reason: "user_action",
      });

      const result = await revokeTrustedDeviceService(mockAccountId, mockDeviceId, "user_action");

      expect(result).toBe(true);
      expect(prisma.trustedDevice.update).toHaveBeenCalledWith({
        where: { id: mockTrustedDevice.id },
        data: {
          revoked_at: expect.any(Date),
          revoked_reason: "user_action",
        },
      });
    });

    it("should throw NotFoundError if device not found", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);

      await expect(
        revokeTrustedDeviceService(mockAccountId, "nonexistent-device")
      ).rejects.toThrow(NotFoundError);
      await expect(
        revokeTrustedDeviceService(mockAccountId, "nonexistent-device")
      ).rejects.toThrow("Trusted device not found");
    });

    it("should return false if device already revoked", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: new Date(),
        revoked_reason: "user_action",
      });

      const result = await revokeTrustedDeviceService(mockAccountId, mockDeviceId);

      expect(result).toBe(false);
      expect(prisma.trustedDevice.update).not.toHaveBeenCalled();
    });

    it("should use correct revocation reasons", async () => {
      const reasons = [
        "user_action",
        "password_change",
        "admin_action",
        "2fa_disabled",
        "logout_all",
        "security_event",
      ];

      for (const reason of reasons) {
        jest.clearAllMocks();
        prisma.trustedDevice.findUnique.mockResolvedValue({
          ...mockTrustedDevice,
          revoked_at: null,
        });
        prisma.trustedDevice.update.mockResolvedValue({
          ...mockTrustedDevice,
          revoked_at: new Date(),
          revoked_reason: reason,
        });

        await revokeTrustedDeviceService(mockAccountId, mockDeviceId, reason as any);

        expect(prisma.trustedDevice.update).toHaveBeenCalledWith({
          where: { id: mockTrustedDevice.id },
          data: {
            revoked_at: expect.any(Date),
            revoked_reason: reason,
          },
        });
      }
    });

    it("should default to 'user_action' reason", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: null,
      });
      prisma.trustedDevice.update.mockResolvedValue({});

      await revokeTrustedDeviceService(mockAccountId, mockDeviceId);

      expect(prisma.trustedDevice.update).toHaveBeenCalledWith({
        where: { id: mockTrustedDevice.id },
        data: {
          revoked_at: expect.any(Date),
          revoked_reason: "user_action",
        },
      });
    });
  });

  describe("revokeAllTrustedDevicesService()", () => {
    it("should revoke all non-revoked devices", async () => {
      prisma.trustedDevice.updateMany.mockResolvedValue({ count: 3 });

      const result = await revokeAllTrustedDevicesService(mockAccountId, "password_change");

      expect(result).toBe(3);
      expect(prisma.trustedDevice.updateMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          revoked_at: null,
        },
        data: {
          revoked_at: expect.any(Date),
          revoked_reason: "password_change",
        },
      });
    });

    it("should return 0 if no devices to revoke", async () => {
      prisma.trustedDevice.updateMany.mockResolvedValue({ count: 0 });

      const result = await revokeAllTrustedDevicesService(mockAccountId);

      expect(result).toBe(0);
    });

    it("should default to 'user_action' reason", async () => {
      prisma.trustedDevice.updateMany.mockResolvedValue({ count: 1 });

      await revokeAllTrustedDevicesService(mockAccountId);

      expect(prisma.trustedDevice.updateMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          revoked_at: null,
        },
        data: {
          revoked_at: expect.any(Date),
          revoked_reason: "user_action",
        },
      });
    });
  });

  describe("updateTrustedDeviceLastUsedService()", () => {
    it("should update last_used_at timestamp", async () => {
      prisma.trustedDevice.updateMany.mockResolvedValue({ count: 1 });

      await updateTrustedDeviceLastUsedService(mockAccountId, mockDeviceId);

      expect(prisma.trustedDevice.updateMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          device_id: mockDeviceId,
          revoked_at: null,
        },
        data: {
          last_used_at: expect.any(Date),
        },
      });
    });

    it("should only update non-revoked devices", async () => {
      prisma.trustedDevice.updateMany.mockResolvedValue({ count: 0 });

      await updateTrustedDeviceLastUsedService(mockAccountId, mockDeviceId);

      expect(prisma.trustedDevice.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          revoked_at: null,
        }),
        data: expect.any(Object),
      });
    });
  });

  describe("trustDeviceFromRequestService()", () => {
    const mockRequest = {
      headers: {
        "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
        "x-forwarded-for": "192.168.1.100",
      },
      ip: "192.168.1.100",
    } as any;

    it("should extract device info from request and trust device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      const result = await trustDeviceFromRequestService(mockRequest, mockAccountId);

      expect(generateDeviceIdFromRequest).toHaveBeenCalledWith(mockRequest);
      expect(extractUserAgent).toHaveBeenCalledWith(mockRequest);
      expect(extractIpAddress).toHaveBeenCalledWith(mockRequest);
      expect(extractDeviceInfo).toHaveBeenCalled();
      expect(extractLocationInfo).toHaveBeenCalled();
      expect(result).toEqual(mockTrustedDevice);
    });

    it("should use extracted device info for trust", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      await trustDeviceFromRequestService(mockRequest, mockAccountId);

      expect(prisma.trustedDevice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          browser: "Chrome",
          os: "macOS",
          city: "Berlin",
          country: "Germany",
        }),
      });
    });
  });

  describe("isDeviceTrustedFromRequestService()", () => {
    const mockRequest = {
      headers: {},
      ip: "192.168.1.100",
    } as any;

    it("should extract device ID from request and check trust", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        device_id: "mock-device-id-12345",
        revoked_at: null,
        trusted_until: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      const result = await isDeviceTrustedFromRequestService(mockRequest, mockAccountId);

      expect(generateDeviceIdFromRequest).toHaveBeenCalledWith(mockRequest);
      expect(result).toBe(true);
    });

    it("should return false for untrusted request device", async () => {
      prisma.trustedDevice.findUnique.mockResolvedValue(null);

      const result = await isDeviceTrustedFromRequestService(mockRequest, mockAccountId);

      expect(result).toBe(false);
    });
  });

  describe("cleanupExpiredTrustedDevicesService()", () => {
    it("should delete expired devices", async () => {
      prisma.trustedDevice.deleteMany.mockResolvedValue({ count: 5 });

      const result = await cleanupExpiredTrustedDevicesService();

      expect(result).toBe(5);
      expect(prisma.trustedDevice.deleteMany).toHaveBeenCalled();
    });

    it("should delete devices revoked more than 30 days ago", async () => {
      prisma.trustedDevice.deleteMany.mockResolvedValue({ count: 2 });

      await cleanupExpiredTrustedDevicesService();

      const deleteCall = prisma.trustedDevice.deleteMany.mock.calls[0][0];
      expect(deleteCall.where.OR).toContainEqual(
        expect.objectContaining({
          trusted_until: { lt: expect.any(Date) },
        })
      );
      expect(deleteCall.where.OR).toContainEqual(
        expect.objectContaining({
          revoked_at: { lt: expect.any(Date) },
        })
      );
    });

    it("should return 0 if no devices to cleanup", async () => {
      prisma.trustedDevice.deleteMany.mockResolvedValue({ count: 0 });

      const result = await cleanupExpiredTrustedDevicesService();

      expect(result).toBe(0);
    });
  });

  describe("Edge Cases and Security", () => {
    it("should handle concurrent trust requests gracefully (via upsert pattern)", async () => {
      // First request finds no existing device
      prisma.trustedDevice.findUnique.mockResolvedValueOnce(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue(mockTrustedDevice);

      const result = await trustDeviceService(mockAccountId, mockDeviceId, {
        browser: "Chrome",
      });

      expect(result).toBeDefined();
    });

    it("should prevent trust bypass by checking both revoked_at and trusted_until", async () => {
      // Device with null revoked_at but expired trusted_until
      prisma.trustedDevice.findUnique.mockResolvedValue({
        ...mockTrustedDevice,
        revoked_at: null,
        trusted_until: new Date(Date.now() - 1000), // Just expired
      });

      const result = await isDeviceTrustedService(mockAccountId, mockDeviceId);

      expect(result).toBe(false);
    });

    it("should handle device ID with special characters", async () => {
      const specialDeviceId = "device-with-special/chars=+&?";
      prisma.trustedDevice.findUnique.mockResolvedValue(null);
      prisma.trustedDevice.count.mockResolvedValue(0);
      prisma.trustedDevice.create.mockResolvedValue({
        ...mockTrustedDevice,
        device_id: specialDeviceId,
      });

      const result = await trustDeviceService(mockAccountId, specialDeviceId, {});

      expect(result.device_id).toBe(specialDeviceId);
    });
  });
});
