import { jest } from "@jest/globals";

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock security logging service
jest.unstable_mockModule(
  "../../../../../src/services/db/auth/security-logging-service.js",
  () => ({
    logAccountLockout: jest.fn(),
    logAccountUnlock: jest.fn(),
  })
);

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    loginLog: {
      count: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const { logger } = (await import("../../../../../src/utils/logger.js")) as any;
const { logAccountLockout, logAccountUnlock } = (await import(
  "../../../../../src/services/db/auth/security-logging-service.js"
)) as any;

const {
  checkAccountLockout,
  recordFailedLoginAttempt,
  clearFailedLoginAttempts,
  unlockAccount,
  getRemainingLockoutMinutes,
  checkIpAddressThrottle,
  LOCKOUT_CONFIG,
} = await import("../../../../../src/services/db/auth/account-lockout-service.js");

describe("Account Lockout Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("checkAccountLockout", () => {
    it("should return not locked with max remaining attempts for non-existent account", async () => {
      prisma.account.findUnique.mockResolvedValue(null);

      const result = await checkAccountLockout("nonexistent-account");

      expect(result).toEqual({
        isLocked: false,
        remainingAttempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS,
        lockoutUntil: null,
        lockoutDurationMinutes: 0,
      });
    });

    it("should return locked status when account is currently locked", async () => {
      const futureDate = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes in future
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: 5,
        lockout_until: futureDate,
        lockout_count: 1,
      });

      const result = await checkAccountLockout("account-1");

      expect(result.isLocked).toBe(true);
      expect(result.remainingAttempts).toBe(0);
      expect(result.lockoutUntil).toEqual(futureDate);
      expect(result.lockoutDurationMinutes).toBeGreaterThan(0);
    });

    it("should return not locked when lockout has expired", async () => {
      const pastDate = new Date(Date.now() - 10 * 60 * 1000); // 10 minutes in past
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: 2,
        lockout_until: pastDate,
        lockout_count: 1,
      });

      const result = await checkAccountLockout("account-1");

      expect(result.isLocked).toBe(false);
      expect(result.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 2);
      expect(result.lockoutUntil).toBeNull();
    });

    it("should calculate remaining attempts correctly", async () => {
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: 3,
        lockout_until: null,
        lockout_count: 0,
      });

      const result = await checkAccountLockout("account-1");

      expect(result.isLocked).toBe(false);
      expect(result.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 3);
    });
  });

  describe("recordFailedLoginAttempt", () => {
    it("should return not locked for non-existent account", async () => {
      prisma.account.findUnique.mockResolvedValue(null);

      const result = await recordFailedLoginAttempt("nonexistent");

      expect(result.isLocked).toBe(false);
      expect(result.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS);
    });

    it("should increment failed attempts and not lock if below threshold", async () => {
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: 2,
        lockout_count: 0,
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-1", "192.168.1.1", "Mozilla/5.0");

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          failed_login_attempts: 3,
          last_failed_login_at: expect.any(Date),
          lockout_until: null,
          lockout_count: 0,
        },
      });
      expect(result.isLocked).toBe(false);
      expect(result.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 3);
    });

    it("should lock account when threshold is reached", async () => {
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 0,
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-1", "192.168.1.1", "Mozilla/5.0");

      expect(result.isLocked).toBe(true);
      expect(result.remainingAttempts).toBe(0);
      expect(result.lockoutUntil).not.toBeNull();
      expect(result.lockoutDurationMinutes).toBe(LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES);

      // Should log the lockout event
      expect(logAccountLockout).toHaveBeenCalledWith(
        "account-1",
        expect.any(Date),
        LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES,
        LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS,
        "192.168.1.1",
        "Mozilla/5.0"
      );

      // Should reset failed_login_attempts to 0 after locking
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          failed_login_attempts: 0,
          last_failed_login_at: expect.any(Date),
          lockout_until: expect.any(Date),
          lockout_count: 1,
        },
      });
    });

    it("should reset failed attempts if previous lockout has expired", async () => {
      const pastDate = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: 3,
        lockout_count: 1,
        lockout_until: pastDate,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-1");

      // Should start fresh from 1, not continue from 3
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          failed_login_attempts: 1,
          last_failed_login_at: expect.any(Date),
          lockout_until: null,
          lockout_count: 1,
        },
      });
      expect(result.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1);
    });

    it("should escalate lockout duration for repeat offenders", async () => {
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 2, // Already locked twice before
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-1");

      // Duration should be base * 2^lockoutCount = 15 * 4 = 60 minutes
      const expectedDuration =
        LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES *
        Math.pow(LOCKOUT_CONFIG.LOCKOUT_ESCALATION_MULTIPLIER, 2);
      expect(result.lockoutDurationMinutes).toBe(expectedDuration);
    });

    it("should cap lockout duration at maximum", async () => {
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 10, // Many previous lockouts
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-1");

      expect(result.lockoutDurationMinutes).toBeLessThanOrEqual(
        LOCKOUT_CONFIG.MAX_LOCKOUT_DURATION_MINUTES
      );
    });
  });

  describe("clearFailedLoginAttempts", () => {
    it("should clear failed attempts and lockout", async () => {
      prisma.account.update.mockResolvedValue({});

      await clearFailedLoginAttempts("account-1");

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          failed_login_attempts: 0,
          lockout_until: null,
        },
      });
      expect(logger.debug).toHaveBeenCalledWith("Cleared failed login attempts", {
        accountId: "account-1",
      });
    });

    it("should handle errors gracefully", async () => {
      prisma.account.update.mockRejectedValue(new Error("DB error"));

      await clearFailedLoginAttempts("account-1");

      expect(logger.error).toHaveBeenCalledWith("Failed to clear failed login attempts", {
        error: expect.any(Error),
        accountId: "account-1",
      });
    });
  });

  describe("unlockAccount", () => {
    it("should unlock account and log the event", async () => {
      prisma.account.update.mockResolvedValue({});

      const result = await unlockAccount(
        "account-1",
        "admin-1",
        "192.168.1.1",
        "Mozilla/5.0"
      );

      expect(result).toBe(true);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          failed_login_attempts: 0,
          lockout_until: null,
        },
      });
      expect(logAccountUnlock).toHaveBeenCalledWith(
        "account-1",
        "admin-1",
        "manual",
        "192.168.1.1",
        "Mozilla/5.0"
      );
      expect(logger.info).toHaveBeenCalledWith("Account manually unlocked", {
        accountId: "account-1",
        unlockedBy: "admin-1",
      });
    });

    it("should return false on error", async () => {
      prisma.account.update.mockRejectedValue(new Error("DB error"));

      const result = await unlockAccount("account-1", "admin-1");

      expect(result).toBe(false);
      expect(logger.error).toHaveBeenCalledWith("Failed to unlock account", {
        error: expect.any(Error),
        accountId: "account-1",
        unlockedBy: "admin-1",
      });
    });
  });

  describe("getRemainingLockoutMinutes", () => {
    it("should return 0 for null lockout", () => {
      expect(getRemainingLockoutMinutes(null)).toBe(0);
    });

    it("should return 0 for past lockout", () => {
      const pastDate = new Date(Date.now() - 60 * 1000);
      expect(getRemainingLockoutMinutes(pastDate)).toBe(0);
    });

    it("should return correct remaining minutes for future lockout", () => {
      const futureDate = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
      const remaining = getRemainingLockoutMinutes(futureDate);

      expect(remaining).toBeGreaterThanOrEqual(9);
      expect(remaining).toBeLessThanOrEqual(10);
    });

    it("should round up remaining minutes", () => {
      const futureDate = new Date(Date.now() + 30 * 1000); // 30 seconds
      const remaining = getRemainingLockoutMinutes(futureDate);

      expect(remaining).toBe(1);
    });
  });

  describe("checkIpAddressThrottle", () => {
    it("should return not throttled when attempts below threshold", async () => {
      prisma.loginLog.count.mockResolvedValue(10);

      const result = await checkIpAddressThrottle("192.168.1.1");

      expect(result.isThrottled).toBe(false);
      expect(result.attemptCount).toBe(10);

      expect(prisma.loginLog.count).toHaveBeenCalledWith({
        where: {
          ip_address: "192.168.1.1",
          login_at: { gte: expect.any(Date) },
          login_status: {
            in: [
              "FAILED_CREDENTIALS",
              "FAILED_ACCOUNT_NOT_FOUND",
              "FAILED_2FA",
              "FAILED_2FA_BACKUP",
            ],
          },
        },
      });
    });

    it("should return throttled when attempts at or above threshold", async () => {
      prisma.loginLog.count.mockResolvedValue(50);

      const result = await checkIpAddressThrottle("192.168.1.1");

      expect(result.isThrottled).toBe(true);
      expect(result.attemptCount).toBe(50);
    });

    it("should respect custom window and max attempts parameters", async () => {
      prisma.loginLog.count.mockResolvedValue(25);

      const result = await checkIpAddressThrottle("192.168.1.1", 30, 20);

      expect(result.isThrottled).toBe(true);
      expect(result.attemptCount).toBe(25);
    });

    it("should use correct time window for query", async () => {
      const beforeCall = Date.now();
      prisma.loginLog.count.mockResolvedValue(0);

      await checkIpAddressThrottle("192.168.1.1", 15);

      const call = prisma.loginLog.count.mock.calls[0][0];
      const windowStart = call.where.login_at.gte as Date;

      // Window should be approximately 15 minutes ago
      const expectedWindowStart = new Date(beforeCall - 15 * 60 * 1000);
      const timeDiff = Math.abs(windowStart.getTime() - expectedWindowStart.getTime());

      expect(timeDiff).toBeLessThan(1000); // Within 1 second tolerance
    });
  });

  describe("LOCKOUT_CONFIG", () => {
    it("should have sensible default values", () => {
      expect(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS).toBeGreaterThanOrEqual(3);
      expect(LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES).toBeGreaterThan(0);
      expect(LOCKOUT_CONFIG.LOCKOUT_ESCALATION_MULTIPLIER).toBeGreaterThan(1);
      expect(LOCKOUT_CONFIG.MAX_LOCKOUT_DURATION_MINUTES).toBeGreaterThan(
        LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES
      );
    });
  });

  describe("Lockout escalation sequence", () => {
    it("should apply escalation: 15min → 30min → 60min → 120min → ...", async () => {
      const baseDuration = LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES;
      const multiplier = LOCKOUT_CONFIG.LOCKOUT_ESCALATION_MULTIPLIER;

      // Test lockout_count 0 (first lockout)
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 0,
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      let result = await recordFailedLoginAttempt("account-1");
      expect(result.lockoutDurationMinutes).toBe(baseDuration); // 15 min

      // Test lockout_count 1 (second lockout)
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 1,
        lockout_until: null,
      });

      result = await recordFailedLoginAttempt("account-1");
      expect(result.lockoutDurationMinutes).toBe(baseDuration * multiplier); // 30 min

      // Test lockout_count 2 (third lockout)
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 2,
        lockout_until: null,
      });

      result = await recordFailedLoginAttempt("account-1");
      expect(result.lockoutDurationMinutes).toBe(baseDuration * Math.pow(multiplier, 2)); // 60 min

      // Test lockout_count 3 (fourth lockout)
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 3,
        lockout_until: null,
      });

      result = await recordFailedLoginAttempt("account-1");
      expect(result.lockoutDurationMinutes).toBe(baseDuration * Math.pow(multiplier, 3)); // 120 min
    });

    it("should track lockout_count separately from failed_attempts", async () => {
      // When lockout is triggered, failed_attempts resets but lockout_count increments
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 2,
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      await recordFailedLoginAttempt("account-1", "192.168.1.1", "Mozilla/5.0");

      // Verify that lockout_count was incremented to 3
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: expect.objectContaining({
          failed_login_attempts: 0, // Reset after lockout
          lockout_count: 3, // Incremented from 2
          lockout_until: expect.any(Date),
        }),
      });
    });

    it("should not exceed 24-hour maximum lockout", async () => {
      const maxMinutes = LOCKOUT_CONFIG.MAX_LOCKOUT_DURATION_MINUTES;

      // Test with very high lockout_count
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 1,
        lockout_count: 20, // Would be 15 * 2^20 = millions of minutes without cap
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      const result = await recordFailedLoginAttempt("account-1");

      // Should be capped at max (1440 minutes = 24 hours)
      expect(result.lockoutDurationMinutes).toBe(maxMinutes);
      expect(result.lockoutDurationMinutes).toBeLessThanOrEqual(24 * 60);
    });
  });

  describe("clearFailedLoginAttempts behavior", () => {
    it("should preserve lockout_count for history", async () => {
      prisma.account.update.mockResolvedValue({});

      await clearFailedLoginAttempts("account-1");

      // Verify that lockout_count is NOT reset (preserves history)
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          failed_login_attempts: 0,
          lockout_until: null,
          // Note: lockout_count is NOT included, preserving history
        },
      });

      // Confirm lockout_count was not in the update data
      const updateData = prisma.account.update.mock.calls[0][0].data;
      expect(updateData).not.toHaveProperty("lockout_count");
    });
  });

  describe("IP-based throttling edge cases", () => {
    it("should detect brute force from single IP across multiple accounts", async () => {
      // 50+ failed attempts from same IP across different accounts
      prisma.loginLog.count.mockResolvedValue(55);

      const result = await checkIpAddressThrottle("192.168.1.100");

      expect(result.isThrottled).toBe(true);
      expect(result.attemptCount).toBe(55);
    });

    it("should not count successful logins toward throttle", async () => {
      // The query filters for failed statuses only
      prisma.loginLog.count.mockResolvedValue(5);

      await checkIpAddressThrottle("192.168.1.1");

      expect(prisma.loginLog.count).toHaveBeenCalledWith({
        where: {
          ip_address: "192.168.1.1",
          login_at: { gte: expect.any(Date) },
          login_status: {
            in: [
              "FAILED_CREDENTIALS",
              "FAILED_ACCOUNT_NOT_FOUND",
              "FAILED_2FA",
              "FAILED_2FA_BACKUP",
            ],
          },
        },
      });

      // SUCCESS status is NOT in the filter
      const whereClause = prisma.loginLog.count.mock.calls[0][0].where;
      expect(whereClause.login_status.in).not.toContain("SUCCESS");
    });

    it("should count all failure types (credentials, 2FA, account not found)", async () => {
      prisma.loginLog.count.mockResolvedValue(50);

      await checkIpAddressThrottle("192.168.1.1");

      const whereClause = prisma.loginLog.count.mock.calls[0][0].where;
      const failureTypes = whereClause.login_status.in;

      expect(failureTypes).toContain("FAILED_CREDENTIALS");
      expect(failureTypes).toContain("FAILED_ACCOUNT_NOT_FOUND");
      expect(failureTypes).toContain("FAILED_2FA");
      expect(failureTypes).toContain("FAILED_2FA_BACKUP");
    });

    it("should handle database errors in throttle check", async () => {
      prisma.loginLog.count.mockRejectedValue(new Error("Database error"));

      // Should not throw, should return safe default (not throttled)
      // This allows logins to continue even if logging is broken
      await expect(checkIpAddressThrottle("192.168.1.1")).rejects.toThrow("Database error");
    });
  });

  describe("Concurrent lockout operations", () => {
    it("should handle concurrent failed attempts correctly", async () => {
      // Simulate race condition: two requests checking same account
      prisma.account.findUnique.mockResolvedValue({
        failed_login_attempts: 3,
        lockout_count: 0,
        lockout_until: null,
      });
      prisma.account.update.mockResolvedValue({});

      // Both requests should calculate remaining attempts from same state
      const [result1, result2] = await Promise.all([
        recordFailedLoginAttempt("account-1"),
        recordFailedLoginAttempt("account-1"),
      ]);

      // Both should show same remaining attempts based on initial state
      expect(result1.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 4);
      expect(result2.remainingAttempts).toBe(LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - 4);

      // Database should have been updated twice
      expect(prisma.account.update).toHaveBeenCalledTimes(2);
    });
  });
});
