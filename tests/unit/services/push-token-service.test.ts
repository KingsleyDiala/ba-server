import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrismaAccount = {
  findFirst: jest.fn(),
  findUnique: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  findMany: jest.fn(),
};

const mockPrismaPushToken = {
  findMany: jest.fn(),
  upsert: jest.fn(),
  deleteMany: jest.fn(),
  updateMany: jest.fn(),
};

jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  default: {
    account: mockPrismaAccount,
    pushToken: mockPrismaPushToken,
  },
}));

describe("Push Token Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("updatePushTokenService (legacy)", () => {
    it("should update push token successfully", async () => {
      const { updatePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";
      const mockPushToken = "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]";
      const mockPlatform = "ios";
      const mockUpdatedAt = new Date();

      // Mock account exists check
      mockPrismaAccount.findFirst.mockResolvedValueOnce({
        id: mockAccountId,
        email: "test@example.com",
      });

      // Mock the update
      mockPrismaAccount.update.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: mockPushToken,
        push_token_platform: mockPlatform,
        push_token_updated_at: mockUpdatedAt,
      });

      const result = await updatePushTokenService({
        accountId: mockAccountId,
        pushToken: mockPushToken,
        platform: mockPlatform,
      });

      expect(result).toEqual({
        id: mockAccountId,
        push_token: mockPushToken,
        push_token_platform: mockPlatform,
        push_token_updated_at: mockUpdatedAt,
      });

      expect(mockPrismaAccount.update).toHaveBeenCalledWith({
        where: { id: mockAccountId },
        data: {
          push_token: mockPushToken,
          push_token_platform: mockPlatform,
          push_token_updated_at: expect.any(Date),
        },
        select: {
          id: true,
          push_token: true,
          push_token_platform: true,
          push_token_updated_at: true,
        },
      });
    });

    it("should remove push token when null is provided", async () => {
      const { updatePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";
      const mockUpdatedAt = new Date();

      // Mock account exists check
      mockPrismaAccount.findFirst.mockResolvedValueOnce({
        id: mockAccountId,
        email: "test@example.com",
      });

      // Mock the update
      mockPrismaAccount.update.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: null,
        push_token_platform: null,
        push_token_updated_at: mockUpdatedAt,
      });

      const result = await updatePushTokenService({
        accountId: mockAccountId,
        pushToken: null,
      });

      expect(result.push_token).toBeNull();
      expect(result.push_token_platform).toBeNull();
    });

    it("should throw error if account ID is not provided", async () => {
      const { updatePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      await expect(
        updatePushTokenService({
          accountId: "",
          pushToken: "some-token",
        })
      ).rejects.toThrow();
    });

    it("should throw error if account does not exist", async () => {
      const { updatePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      // Mock account does not exist
      mockPrismaAccount.findFirst.mockResolvedValueOnce(null);

      await expect(
        updatePushTokenService({
          accountId: "non-existent-account-id",
          pushToken: "some-token",
        })
      ).rejects.toThrow();
    });
  });

  describe("registerPushTokenService (multi-device)", () => {
    it("should register a new push token", async () => {
      const { registerPushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";
      const mockToken = "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]";
      const mockPlatform = "ios";
      const mockDeviceId = "device-123";

      // Mock account exists check
      mockPrismaAccount.findFirst.mockResolvedValueOnce({
        id: mockAccountId,
        email: "test@example.com",
      });

      // Mock upsert
      mockPrismaPushToken.upsert.mockResolvedValueOnce({
        id: "push-token-id-1",
        account_id: mockAccountId,
        token: mockToken,
        platform: mockPlatform,
        device_id: mockDeviceId,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      });

      // Mock legacy field update
      mockPrismaAccount.update.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: mockToken,
      });

      const result = await registerPushTokenService({
        accountId: mockAccountId,
        token: mockToken,
        platform: mockPlatform,
        deviceId: mockDeviceId,
      });

      expect(result.token).toBe(mockToken);
      expect(result.platform).toBe(mockPlatform);
      expect(result.device_id).toBe(mockDeviceId);
      expect(result.is_active).toBe(true);
    });

    it("should remove existing token for device before registering new one", async () => {
      const { registerPushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";
      const mockToken = "ExponentPushToken[new-token]";
      const mockDeviceId = "device-123";

      // Mock account exists check
      mockPrismaAccount.findFirst.mockResolvedValueOnce({
        id: mockAccountId,
        email: "test@example.com",
      });

      // Mock delete for device
      mockPrismaPushToken.deleteMany.mockResolvedValueOnce({ count: 1 });

      // Mock upsert
      mockPrismaPushToken.upsert.mockResolvedValueOnce({
        id: "push-token-id-1",
        account_id: mockAccountId,
        token: mockToken,
        platform: "android",
        device_id: mockDeviceId,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      });

      // Mock legacy field update
      mockPrismaAccount.update.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: mockToken,
      });

      await registerPushTokenService({
        accountId: mockAccountId,
        token: mockToken,
        deviceId: mockDeviceId,
      });

      expect(mockPrismaPushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          device_id: mockDeviceId,
        },
      });
    });

    it("should throw error if token is not provided", async () => {
      const { registerPushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      // Mock account exists check
      mockPrismaAccount.findFirst.mockResolvedValueOnce({
        id: "test-account-id",
        email: "test@example.com",
      });

      await expect(
        registerPushTokenService({
          accountId: "test-account-id",
          token: "",
        })
      ).rejects.toThrow();
    });
  });

  describe("removePushTokenService (multi-device)", () => {
    it("should remove a specific token", async () => {
      const { removePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";
      const mockToken = "ExponentPushToken[xxxx]";

      // Mock delete
      mockPrismaPushToken.deleteMany.mockResolvedValueOnce({ count: 1 });

      // Mock account check for legacy cleanup
      mockPrismaAccount.findUnique.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: mockToken,
      });

      // Mock legacy cleanup
      mockPrismaAccount.update.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: null,
      });

      const result = await removePushTokenService({
        accountId: mockAccountId,
        token: mockToken,
      });

      expect(result).toBe(1);
      expect(mockPrismaPushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          token: mockToken,
        },
      });
    });

    it("should remove all tokens for account when no token or device specified", async () => {
      const { removePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";

      // Mock delete all
      mockPrismaPushToken.deleteMany.mockResolvedValueOnce({ count: 3 });

      // Mock legacy cleanup
      mockPrismaAccount.update.mockResolvedValueOnce({
        id: mockAccountId,
        push_token: null,
      });

      const result = await removePushTokenService({
        accountId: mockAccountId,
      });

      expect(result).toBe(3);
      expect(mockPrismaPushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
        },
      });
    });

    it("should remove tokens by device ID", async () => {
      const { removePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const mockAccountId = "test-account-id-123";
      const mockDeviceId = "device-456";

      // Mock delete by device
      mockPrismaPushToken.deleteMany.mockResolvedValueOnce({ count: 1 });

      const result = await removePushTokenService({
        accountId: mockAccountId,
        deviceId: mockDeviceId,
      });

      expect(result).toBe(1);
      expect(mockPrismaPushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: mockAccountId,
          device_id: mockDeviceId,
        },
      });
    });
  });

  describe("getAccountsWithPushTokensService (multi-device)", () => {
    it("should return accounts with all their push tokens", async () => {
      const { getAccountsWithPushTokensService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      // Mock push tokens from new table
      mockPrismaPushToken.findMany.mockResolvedValueOnce([
        {
          account_id: "account-1",
          token: "ExponentPushToken[xxxx1]",
          platform: "ios",
        },
        {
          account_id: "account-1",
          token: "ExponentPushToken[xxxx2]",
          platform: "android",
        },
        {
          account_id: "account-2",
          token: "ExponentPushToken[xxxx3]",
          platform: "ios",
        },
      ]);

      // Mock legacy accounts (should be merged)
      mockPrismaAccount.findMany.mockResolvedValueOnce([]);

      const result = await getAccountsWithPushTokensService([
        "account-1",
        "account-2",
        "account-3",
      ]);

      // Should group tokens by account
      expect(result).toHaveLength(2);

      const account1 = result.find((a) => a.id === "account-1");
      expect(account1?.tokens).toHaveLength(2);

      const account2 = result.find((a) => a.id === "account-2");
      expect(account2?.tokens).toHaveLength(1);
    });

    it("should merge legacy tokens with new table tokens", async () => {
      const { getAccountsWithPushTokensService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      // Mock push tokens from new table
      mockPrismaPushToken.findMany.mockResolvedValueOnce([
        {
          account_id: "account-1",
          token: "ExponentPushToken[xxxx1]",
          platform: "ios",
        },
      ]);

      // Mock legacy accounts with additional token
      mockPrismaAccount.findMany.mockResolvedValueOnce([
        {
          id: "account-1",
          push_token: "ExponentPushToken[legacy-token]",
          push_token_platform: "android",
        },
      ]);

      const result = await getAccountsWithPushTokensService(["account-1"]);

      // Should have both tokens
      const account1 = result.find((a) => a.id === "account-1");
      expect(account1?.tokens).toHaveLength(2);
    });

    it("should avoid duplicate tokens when merging", async () => {
      const { getAccountsWithPushTokensService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const sameToken = "ExponentPushToken[same-token]";

      // Mock push tokens from new table
      mockPrismaPushToken.findMany.mockResolvedValueOnce([
        {
          account_id: "account-1",
          token: sameToken,
          platform: "ios",
        },
      ]);

      // Mock legacy account with same token
      mockPrismaAccount.findMany.mockResolvedValueOnce([
        {
          id: "account-1",
          push_token: sameToken,
          push_token_platform: "ios",
        },
      ]);

      const result = await getAccountsWithPushTokensService(["account-1"]);

      // Should only have one token (deduplicated)
      const account1 = result.find((a) => a.id === "account-1");
      expect(account1?.tokens).toHaveLength(1);
    });

    it("should return empty array for empty account IDs", async () => {
      const { getAccountsWithPushTokensService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const result = await getAccountsWithPushTokensService([]);

      expect(result).toEqual([]);
      expect(mockPrismaPushToken.findMany).not.toHaveBeenCalled();
    });
  });

  describe("deactivatePushTokenService", () => {
    it("should deactivate push token in both tables", async () => {
      const { deactivatePushTokenService } = await import(
        "../../../src/services/db/auth/account-service.js"
      );

      const invalidToken = "ExponentPushToken[invalid]";

      // Mock update in push_tokens table
      mockPrismaPushToken.updateMany.mockResolvedValueOnce({ count: 1 });

      // Mock clear from legacy field
      mockPrismaAccount.updateMany.mockResolvedValueOnce({ count: 1 });

      await deactivatePushTokenService(invalidToken);

      expect(mockPrismaPushToken.updateMany).toHaveBeenCalledWith({
        where: { token: invalidToken },
        data: { is_active: false },
      });

      expect(mockPrismaAccount.updateMany).toHaveBeenCalledWith({
        where: { push_token: invalidToken },
        data: {
          push_token: null,
          push_token_platform: null,
        },
      });
    });
  });
});
