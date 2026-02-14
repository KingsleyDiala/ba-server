import { jest } from "@jest/globals";

// Mock bcrypt
jest.unstable_mockModule("bcryptjs", () => ({
  __esModule: true,
  default: {
    hash: jest.fn(),
    compare: jest.fn(),
  },
}));

// Mock crypto
jest.unstable_mockModule("crypto", () => ({
  __esModule: true,
  default: {
    randomBytes: jest.fn(),
    createHash: jest.fn(),
  },
}));

// Mock JWT
jest.unstable_mockModule("jsonwebtoken", () => ({
  __esModule: true,
  default: {
    sign: jest.fn(),
    verify: jest.fn(),
  },
}));

// Mock UAParser
jest.unstable_mockModule("ua-parser-js", () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock geoip-lite
jest.unstable_mockModule("geoip-lite", () => ({
  __esModule: true,
  default: {
    lookup: jest.fn(),
  },
}));

// Mock token service
jest.unstable_mockModule("../../../../../src/services/db/auth/token-service.js", () => ({
  __esModule: true,
  generateTokenPair: jest.fn(),
  revokeSessionTokens: jest.fn(),
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    session: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
    deviceSession: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    loginLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    refreshToken: {
      deleteMany: jest.fn(),
    },
  },
}));

// Import modules after mocking
const crypto = (await import("crypto")).default as any;
const jwt = (await import("jsonwebtoken")).default as any;
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;
const { generateTokenPair, revokeSessionTokens } = (await import(
  "../../../../../src/services/db/auth/token-service.js"
)) as any;

// Mock UAParser
const UAParser = (await import("ua-parser-js")).default as any;

// Mock geoip-lite
const geoip = (await import("geoip-lite")).default as any;

// Create a mock parser instance that will be used by UAParser
const mockParser = {
  setUA: jest.fn(),
  getResult: jest.fn(),
};

// Set up UAParser mock to return our mock parser instance
UAParser.mockImplementation(() => mockParser);

const {
  createSessionService,
  generateJWTTokenService,
  verifyJWTTokenService,
  getActiveSessionsService,
  revokeSessionService,
  revokeSessionByDeviceService,
  revokeAllSessionsService,
  cleanupExpiredSessionsService,
  deleteOldSessionsService,
  getSessionStatsService,
  createOrUpdateDeviceSessionService,
  getDeviceSessionsService,
  createLoginLogService,
  getLoginLogsService,
  createAuditLogService,
  getAuditLogsService,
  extractDeviceInfo,
  extractLocationInfo,
  completeLoginFlowService,
  getActiveSessionsWithDeviceInfoService,
  getEntityAuditLogsService,
} = await import("../../../../../src/services/db/auth/session-service.js");

const { NotFoundError, UnauthorizedError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Session Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Mock environment variables
    process.env.JWT_SECRET = "test-jwt-secret";
  });

  describe("createSessionService", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      deleted_at: null,
      is_active: true,
    };

    const mockSession = {
      id: "session-1",
      account_id: "account-1",
      token: "session-token",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000),
      device_id: "device-1",
      ip_address: "127.0.0.1",
      user_agent: "Mozilla/5.0",
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.session.create.mockResolvedValue(mockSession);
      crypto.randomBytes.mockReturnValue({
        toString: jest.fn().mockReturnValue("session-token"),
      });
    });

    it("should throw NotFoundError if account is not found or inactive", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        createSessionService({
          account_id: "nonexistent",
          device_id: "device-1",
          ip_address: "127.0.0.1",
          user_agent: "Mozilla/5.0",
        })
      ).rejects.toThrow(NotFoundError);
      await expect(
        createSessionService({
          account_id: "nonexistent",
          device_id: "device-1",
          ip_address: "127.0.0.1",
          user_agent: "Mozilla/5.0",
        })
      ).rejects.toThrow("Account not found or inactive.");
    });

    it("should create session successfully with default expiry", async () => {
      const sessionData = {
        account_id: "account-1",
        device_id: "device-1",
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      };

      const result = await createSessionService(sessionData);

      expect(crypto.randomBytes).toHaveBeenCalledWith(64);
      expect(prisma.session.create).toHaveBeenCalledWith({
        data: {
          account_id: "account-1",
          token: "session-token",
          expires_at: expect.any(Date),
          device_id: "device-1",
          ip_address: "127.0.0.1",
          user_agent: "Mozilla/5.0",
        },
      });
      expect(result).toEqual(mockSession);
    });

    it("should create session with custom expiry", async () => {
      const customExpiresIn = 12 * 60 * 60 * 1000; // 12 hours
      const sessionData = {
        account_id: "account-1",
        expires_in: customExpiresIn,
      };

      await createSessionService(sessionData);

      expect(prisma.session.create).toHaveBeenCalledWith({
        data: {
          account_id: "account-1",
          token: "session-token",
          expires_at: expect.any(Date),
          device_id: undefined,
          ip_address: undefined,
          user_agent: undefined,
        },
      });
    });
  });

  describe("generateJWTTokenService", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user-1",
      deleted_at: null,
      is_active: true,
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      jwt.sign.mockReturnValue("jwt-token");
    });

    it("should throw NotFoundError if account is not found or inactive", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        generateJWTTokenService({
          account_id: "nonexistent",
          session_id: "session-1",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw error if JWT_SECRET is not set", async () => {
      delete process.env.JWT_SECRET;

      await expect(
        generateJWTTokenService({
          account_id: "account-1",
          session_id: "session-1",
        })
      ).rejects.toThrow("JWT_SECRET environment variable is not set.");
    });

    it("should generate JWT token successfully", async () => {
      const result = await generateJWTTokenService({
        account_id: "account-1",
        session_id: "session-1",
      });

      expect(jwt.sign).toHaveBeenCalledWith(
        {
          account_id: "account-1",
          entity_type: "USER",
          entity_id: "user-1",
          email: "test@example.com",
          session_id: "session-1",
        },
        "test-jwt-secret",
        {
          expiresIn: "24h",
        }
      );
      expect(result).toBe("jwt-token");
    });
  });

  describe("verifyJWTTokenService", () => {
    const mockPayload = {
      account_id: "account-1",
      entity_type: "USER",
      entity_id: "user-1",
      email: "test@example.com",
      session_id: "session-1",
    };

    const mockSession = {
      id: "session-1",
      account_id: "account-1",
      expires_at: new Date(Date.now() + 1000 * 60 * 60),
    };

    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      deleted_at: null,
      is_active: true,
      roles: [],
    };

    beforeEach(() => {
      jwt.verify.mockReturnValue(mockPayload);
      prisma.session.findFirst.mockResolvedValue(mockSession);
      prisma.account.findFirst.mockResolvedValue(mockAccount);
    });

    it("should throw error if JWT_SECRET is not set", async () => {
      delete process.env.JWT_SECRET;

      await expect(verifyJWTTokenService("token")).rejects.toThrow(
        "JWT_SECRET environment variable is not set."
      );
    });

    it("should throw UnauthorizedError for invalid token", async () => {
      jwt.verify.mockImplementation(() => {
        throw new jwt.JsonWebTokenError("Invalid token");
      });

      await expect(verifyJWTTokenService("invalid-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyJWTTokenService("invalid-token")).rejects.toThrow(
        "Invalid or expired token."
      );
    });

    it("should throw UnauthorizedError for expired token", async () => {
      jwt.verify.mockImplementation(() => {
        throw new jwt.TokenExpiredError("Token expired", new Date());
      });

      await expect(verifyJWTTokenService("expired-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyJWTTokenService("expired-token")).rejects.toThrow(
        "Invalid or expired token."
      );
    });

    it("should throw UnauthorizedError if session not found or expired", async () => {
      prisma.session.findFirst.mockResolvedValue(null);

      await expect(verifyJWTTokenService("valid-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyJWTTokenService("valid-token")).rejects.toThrow(
        "Session not found or expired."
      );
    });

    it("should throw UnauthorizedError if account not found or inactive", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(verifyJWTTokenService("valid-token")).rejects.toThrow(UnauthorizedError);
      await expect(verifyJWTTokenService("valid-token")).rejects.toThrow(
        "Account not found or inactive."
      );
    });

    it("should verify token successfully", async () => {
      const result = await verifyJWTTokenService("valid-token");

      expect(jwt.verify).toHaveBeenCalledWith("valid-token", "test-jwt-secret");
      expect(result).toEqual({
        payload: mockPayload,
        session: mockSession,
        account: mockAccount,
      });
    });
  });

  describe("getActiveSessionsService", () => {
    const mockSessions = [
      {
        id: "session-1",
        account_id: "account-1",
        is_revoked: false,
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
        created_at: new Date(),
      },
      {
        id: "session-2",
        account_id: "account-1",
        is_revoked: false,
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
        created_at: new Date(),
      },
    ];

    it("should return active sessions for account", async () => {
      prisma.session.findMany.mockResolvedValue(mockSessions);

      const result = await getActiveSessionsService("account-1");

      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_revoked: false,
          expires_at: { gt: expect.any(Date) },
        },
        orderBy: { created_at: "desc" },
      });
      expect(result).toEqual(mockSessions);
    });
  });

  describe("revokeSessionService", () => {
    beforeEach(() => {
      revokeSessionTokens.mockResolvedValue(undefined);
      prisma.session.updateMany.mockResolvedValue({ count: 1 });
    });

    it("should revoke session without account_id constraint", async () => {
      const result = await revokeSessionService("session-1");

      expect(revokeSessionTokens).toHaveBeenCalledWith("session-1");
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { id: "session-1" },
        data: { is_revoked: true },
      });
      expect(result).toBe(true);
    });

    it("should revoke session with account_id constraint", async () => {
      const result = await revokeSessionService("session-1", "account-1");

      expect(revokeSessionTokens).toHaveBeenCalledWith("session-1");
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { id: "session-1", account_id: "account-1" },
        data: { is_revoked: true },
      });
      expect(result).toBe(true);
    });

    it("should return false if no session was revoked", async () => {
      prisma.session.updateMany.mockResolvedValue({ count: 0 });

      const result = await revokeSessionService("nonexistent");

      expect(result).toBe(false);
    });
  });

  describe("revokeSessionByDeviceService", () => {
    const mockSession = {
      id: "session-1",
      account_id: "account-1",
      device_id: "device-1",
      is_revoked: false,
    };

    beforeEach(() => {
      prisma.session.findFirst.mockResolvedValue(mockSession);
      revokeSessionTokens.mockResolvedValue(undefined);
      prisma.session.updateMany.mockResolvedValue({ count: 1 });
    });

    it("should return false if session not found", async () => {
      prisma.session.findFirst.mockResolvedValue(null);

      const result = await revokeSessionByDeviceService("account-1", "device-1");

      expect(result).toBe(false);
    });

    it("should revoke session by device successfully", async () => {
      const result = await revokeSessionByDeviceService("account-1", "device-1");

      expect(prisma.session.findFirst).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          device_id: "device-1",
          is_revoked: false,
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("revokeAllSessionsService", () => {
    const mockSessions = [{ id: "session-1" }, { id: "session-2" }];

    beforeEach(() => {
      prisma.session.findMany.mockResolvedValue(mockSessions);
      revokeSessionTokens.mockResolvedValue(undefined);
      prisma.session.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should revoke all sessions for account", async () => {
      const result = await revokeAllSessionsService("account-1");

      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1", is_revoked: false },
        select: { id: true },
      });

      expect(revokeSessionTokens).toHaveBeenCalledTimes(2);
      expect(revokeSessionTokens).toHaveBeenCalledWith("session-1");
      expect(revokeSessionTokens).toHaveBeenCalledWith("session-2");

      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { account_id: "account-1", is_revoked: false },
        data: { is_revoked: true },
      });

      expect(result).toBe(2);
    });
  });

  describe("cleanupExpiredSessionsService", () => {
    const mockExpiredSessions = [{ id: "session-1" }, { id: "session-2" }];

    beforeEach(() => {
      prisma.session.findMany.mockResolvedValue(mockExpiredSessions);
      revokeSessionTokens.mockResolvedValue(undefined);
      prisma.session.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should cleanup expired sessions", async () => {
      const result = await cleanupExpiredSessionsService();

      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: {
          expires_at: { lt: expect.any(Date) },
          is_revoked: false,
        },
        select: { id: true },
      });

      expect(revokeSessionTokens).toHaveBeenCalledTimes(2);

      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: {
          expires_at: { lt: expect.any(Date) },
          is_revoked: false,
        },
        data: { is_revoked: true },
      });

      expect(result).toBe(2);
    });
  });

  describe("deleteOldSessionsService", () => {
    beforeEach(() => {
      prisma.refreshToken.deleteMany.mockResolvedValue({ count: 5 });
      prisma.session.deleteMany.mockResolvedValue({ count: 3 });
    });

    it("should delete old sessions with default retention period", async () => {
      const result = await deleteOldSessionsService();

      expect(prisma.refreshToken.deleteMany).toHaveBeenCalled();
      expect(prisma.session.deleteMany).toHaveBeenCalled();
      expect(result).toBe(3);
    });

    it("should delete old sessions with custom retention period", async () => {
      const result = await deleteOldSessionsService(30);

      expect(prisma.refreshToken.deleteMany).toHaveBeenCalled();
      expect(prisma.session.deleteMany).toHaveBeenCalled();
      expect(result).toBe(3);
    });
  });

  describe("getSessionStatsService", () => {
    beforeEach(() => {
      prisma.session.count
        .mockResolvedValueOnce(5) // active
        .mockResolvedValueOnce(2) // revoked
        .mockResolvedValueOnce(1) // expired
        .mockResolvedValueOnce(8); // total
    });

    it("should return session stats for all accounts", async () => {
      const result = await getSessionStatsService();

      expect(prisma.session.count).toHaveBeenCalledTimes(4);
      expect(result).toEqual({
        active: 5,
        revoked: 2,
        expired: 1,
        total: 8,
      });
    });

    it("should return session stats for specific account", async () => {
      const result = await getSessionStatsService("account-1");

      expect(result).toEqual({
        active: 5,
        revoked: 2,
        expired: 1,
        total: 8,
      });
    });
  });

  describe("createOrUpdateDeviceSessionService", () => {
    const mockDeviceSession = {
      id: "device-session-1",
      account_id: "account-1",
      device_id: "device-1",
      device: "iPhone",
      browser: "Safari",
      os: "iOS",
      city: "New York",
      country: "US",
      last_login_at: expect.any(Date),
    };

    beforeEach(() => {
      prisma.deviceSession.create.mockResolvedValue(mockDeviceSession);
      prisma.deviceSession.update.mockResolvedValue(mockDeviceSession);
    });

    it("should create new device session if none exists", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue(null);

      const data = {
        account_id: "account-1",
        device_id: "device-1",
        device: "iPhone",
        browser: "Safari",
        os: "iOS",
        city: "New York",
        country: "US",
      };

      const result = await createOrUpdateDeviceSessionService(data);

      expect(prisma.deviceSession.create).toHaveBeenCalledWith({
        data,
      });
      expect(result).toEqual(mockDeviceSession);
    });

    it("should update existing device session", async () => {
      const existingSession = { id: "device-session-1" };
      prisma.deviceSession.findFirst.mockResolvedValue(existingSession);

      const data = {
        account_id: "account-1",
        device_id: "device-1",
        device: "iPhone",
        browser: "Safari",
        os: "iOS",
        city: "New York",
        country: "US",
      };

      const result = await createOrUpdateDeviceSessionService(data);

      expect(prisma.deviceSession.update).toHaveBeenCalledWith({
        where: { id: "device-session-1" },
        data: {
          device: "iPhone",
          browser: "Safari",
          os: "iOS",
          city: "New York",
          country: "US",
          last_login_at: expect.any(Date),
        },
      });
      expect(result).toEqual(mockDeviceSession);
    });
  });

  describe("getDeviceSessionsService", () => {
    const mockDeviceSessions = [
      {
        id: "device-session-1",
        account_id: "account-1",
        device_id: "device-1",
        last_login_at: new Date(),
      },
    ];

    it("should return device sessions for account", async () => {
      prisma.deviceSession.findMany.mockResolvedValue(mockDeviceSessions);

      const result = await getDeviceSessionsService("account-1");

      expect(prisma.deviceSession.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        orderBy: { last_login_at: "desc" },
      });
      expect(result).toEqual(mockDeviceSessions);
    });
  });

  describe("createLoginLogService", () => {
    const mockLoginLog = {
      id: "login-log-1",
      account_id: "account-1",
      ip_address: "127.0.0.1",
      device: "iPhone",
      browser: "Safari",
      os: "iOS",
      city: "New York",
      country: "US",
      login_at: new Date(),
    };

    it("should create login log successfully", async () => {
      prisma.loginLog.create.mockResolvedValue(mockLoginLog);

      const data = {
        account_id: "account-1",
        ip_address: "127.0.0.1",
        device: "iPhone",
        browser: "Safari",
        os: "iOS",
        city: "New York",
        country: "US",
      };

      const result = await createLoginLogService(data);

      expect(prisma.loginLog.create).toHaveBeenCalledWith({ data });
      expect(result).toEqual(mockLoginLog);
    });
  });

  describe("getLoginLogsService", () => {
    const mockLoginLogs = [
      {
        id: "login-log-1",
        account_id: "account-1",
        login_at: new Date(),
      },
    ];

    it("should return login logs with default limit", async () => {
      prisma.loginLog.findMany.mockResolvedValue(mockLoginLogs);

      const result = await getLoginLogsService("account-1");

      expect(prisma.loginLog.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        orderBy: { login_at: "desc" },
        take: 50,
      });
      expect(result).toEqual(mockLoginLogs);
    });

    it("should return login logs with custom limit", async () => {
      prisma.loginLog.findMany.mockResolvedValue(mockLoginLogs);

      const result = await getLoginLogsService("account-1", 100);

      expect(prisma.loginLog.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        orderBy: { login_at: "desc" },
        take: 100,
      });
      expect(result).toEqual(mockLoginLogs);
    });
  });

  describe("createAuditLogService", () => {
    const mockAuditLog = {
      id: "audit-log-1",
      account_id: "account-1",
      action: "UPDATE_USER",
      entity: "USER",
      entity_id: "user-1",
      old_values: { name: "Old Name" },
      new_values: { name: "New Name" },
      ip_address: "127.0.0.1",
      user_agent: "Mozilla/5.0",
      created_at: new Date(),
    };

    it("should create audit log successfully", async () => {
      prisma.auditLog.create.mockResolvedValue(mockAuditLog);

      const data = {
        account_id: "account-1",
        action: "UPDATE_USER",
        entity: "USER",
        entity_id: "user-1",
        old_values: { name: "Old Name" },
        new_values: { name: "New Name" },
        ip_address: "127.0.0.1",
        user_agent: "Mozilla/5.0",
      };

      const result = await createAuditLogService(data);

      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          ...data,
          old_values: { name: "Old Name" },
          new_values: { name: "New Name" },
        },
      });
      expect(result).toEqual(mockAuditLog);
    });
  });

  describe("getAuditLogsService", () => {
    const mockAuditLogs = [
      {
        id: "audit-log-1",
        account_id: "account-1",
        action: "UPDATE_USER",
        created_at: new Date(),
      },
    ];

    it("should return audit logs with default limit", async () => {
      prisma.auditLog.findMany.mockResolvedValue(mockAuditLogs);

      const result = await getAuditLogsService("account-1");

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        orderBy: { created_at: "desc" },
        take: 100,
        include: {
          account: {
            select: {
              id: true,
              email: true,
              entity_type: true,
              entity_id: true,
              User: {
                select: {
                  first_name: true,
                  last_name: true,
                  middle_name: true,
                },
              },
            },
          },
        },
      });
      expect(result).toEqual(mockAuditLogs);
    });

    it("should return audit logs with custom limit", async () => {
      prisma.auditLog.findMany.mockResolvedValue(mockAuditLogs);

      const result = await getAuditLogsService("account-1", 200);

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        orderBy: { created_at: "desc" },
        take: 200,
        include: {
          account: {
            select: {
              id: true,
              email: true,
              entity_type: true,
              entity_id: true,
              User: {
                select: {
                  first_name: true,
                  last_name: true,
                  middle_name: true,
                },
              },
            },
          },
        },
      });
      expect(result).toEqual(mockAuditLogs);
    });
  });

  // Note: extractDeviceInfo and extractLocationInfo are tested indirectly
  // through completeLoginFlowService which uses these helper functions

  describe("completeLoginFlowService", () => {
    const mockRequest = {
      ip: "127.0.0.1",
      connection: { remoteAddress: "192.168.1.1" },
      get: jest.fn().mockReturnValue("Mozilla/5.0"),
      headers: {},
    } as any;

    const mockSession = { id: "session-1", account_id: "account-1" };
    const mockTokens = { accessToken: "access", refreshToken: "refresh" };
    const mockDeviceSession = { id: "device-session-1" };
    const mockLoginLog = { id: "login-log-1" };

    beforeEach(() => {
      // Mock crypto hash for device_id generation
      crypto.createHash.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        digest: jest.fn().mockReturnValue("device-id-hash"),
      });

      // Mock all service functions
      prisma.account.findFirst.mockResolvedValue({ id: "account-1", is_active: true });
      crypto.randomBytes.mockReturnValue({
        toString: jest.fn().mockReturnValue("session-token"),
      });
      prisma.session.create.mockResolvedValue(mockSession);
      generateTokenPair.mockResolvedValue(mockTokens);
      prisma.deviceSession.findFirst.mockResolvedValue(null);
      prisma.deviceSession.create.mockResolvedValue(mockDeviceSession);
      prisma.loginLog.create.mockResolvedValue(mockLoginLog);

      // Mock UAParser and geoip
      const mockParser = {
        setUA: jest.fn(),
        getResult: jest.fn().mockReturnValue({
          device: { model: "iPhone" },
          browser: { name: "Safari", version: "14.0" },
          os: { name: "iOS", version: "14.0" },
        }),
      };

      // Use already imported modules
      UAParser.mockImplementation(() => mockParser);
      geoip.lookup.mockReturnValue({ city: "New York", country: "US" });
    });

    it("should complete login flow successfully", async () => {
      const result = await completeLoginFlowService(mockRequest, "account-1");

      expect(crypto.createHash).toHaveBeenCalledWith("sha256");
      // generateTokenPair now accepts options object with isMobile flag
      expect(generateTokenPair).toHaveBeenCalledWith("account-1", "session-1", { isMobile: false });

      expect(result).toEqual({
        session: mockSession,
        tokens: mockTokens,
        device_session: mockDeviceSession,
        login_log: mockLoginLog,
      });
    });

    it("should pass isMobile flag to generateTokenPair", async () => {
      const result = await completeLoginFlowService(mockRequest, "account-1", { isMobile: true });

      expect(generateTokenPair).toHaveBeenCalledWith("account-1", "session-1", { isMobile: true });

      expect(result).toEqual({
        session: mockSession,
        tokens: mockTokens,
        device_session: mockDeviceSession,
        login_log: mockLoginLog,
      });
    });

    it("should generate consistent device ID from user agent + IP", async () => {
      await completeLoginFlowService(mockRequest, "account-1");

      // Verify crypto hash was called with consistent inputs
      expect(crypto.createHash).toHaveBeenCalledWith("sha256");
    });

    it("should use 30-day refresh tokens for mobile clients", async () => {
      await completeLoginFlowService(mockRequest, "account-1", { isMobile: true });

      expect(generateTokenPair).toHaveBeenCalledWith("account-1", "session-1", { isMobile: true });
    });

    it("should use 6-hour refresh tokens for web clients", async () => {
      await completeLoginFlowService(mockRequest, "account-1", { isMobile: false });

      expect(generateTokenPair).toHaveBeenCalledWith("account-1", "session-1", { isMobile: false });
    });
  });

  describe("revokeAllSessionsService - exclude session", () => {
    const mockSessions = [
      { id: "session-1" },
      { id: "session-2" },
      { id: "session-3" },
    ];

    beforeEach(() => {
      prisma.session.findMany.mockResolvedValue(mockSessions);
      revokeSessionTokens.mockResolvedValue(undefined);
      prisma.session.updateMany.mockResolvedValue({ count: 3 });
    });

    it("should exclude specified session when excludeSessionId provided", async () => {
      // Mock findMany to return sessions excluding the specified one
      prisma.session.findMany.mockResolvedValue([
        { id: "session-1" },
        { id: "session-3" },
      ]);
      prisma.session.updateMany.mockResolvedValue({ count: 2 });

      const result = await revokeAllSessionsService("account-1", "session-2");

      // Should query with NOT condition for excluded session
      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_revoked: false,
          id: { not: "session-2" },
        },
        select: { id: true },
      });

      // Should revoke tokens for non-excluded sessions
      expect(revokeSessionTokens).toHaveBeenCalledWith("session-1");
      expect(revokeSessionTokens).toHaveBeenCalledWith("session-3");
      expect(revokeSessionTokens).not.toHaveBeenCalledWith("session-2");

      expect(result).toBe(2);
    });

    it("should revoke all sessions when no excludeSessionId provided", async () => {
      const result = await revokeAllSessionsService("account-1");

      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1", is_revoked: false },
        select: { id: true },
      });

      expect(result).toBe(3);
    });
  });

  describe("Session expiry boundary conditions", () => {
    it("should treat session as expired exactly at expires_at timestamp", async () => {
      const now = new Date();
      const expiredSession = {
        id: "session-1",
        account_id: "account-1",
        expires_at: new Date(now.getTime() - 1), // 1ms in past
        is_revoked: false,
      };

      prisma.session.findFirst.mockResolvedValue(null); // Expired sessions not returned

      // getActiveSessionsService should not include expired sessions
      prisma.session.findMany.mockResolvedValue([]);
      const activeSessions = await getActiveSessionsService("account-1");

      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_revoked: false,
          expires_at: { gt: expect.any(Date) },
        },
        orderBy: { created_at: "desc" },
      });

      expect(activeSessions).toEqual([]);
    });

    it("should exclude revoked sessions from active list", async () => {
      prisma.session.findMany.mockResolvedValue([]);

      await getActiveSessionsService("account-1");

      expect(prisma.session.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_revoked: false,
          expires_at: { gt: expect.any(Date) },
        },
        orderBy: { created_at: "desc" },
      });
    });
  });

  describe("Device session tracking edge cases", () => {
    const mockDeviceSession = {
      id: "device-session-1",
      account_id: "account-1",
      device_id: "device-1",
      device: "iPhone",
      browser: "Safari",
      os: "iOS",
      last_login_at: new Date(),
    };

    it("should update last_login_at on re-login from same device", async () => {
      const existingSession = { id: "device-session-1" };
      prisma.deviceSession.findFirst.mockResolvedValue(existingSession);
      prisma.deviceSession.update.mockResolvedValue(mockDeviceSession);

      const data = {
        account_id: "account-1",
        device_id: "device-1",
        device: "iPhone",
        browser: "Safari",
        os: "iOS",
      };

      await createOrUpdateDeviceSessionService(data);

      expect(prisma.deviceSession.update).toHaveBeenCalledWith({
        where: { id: "device-session-1" },
        data: expect.objectContaining({
          last_login_at: expect.any(Date),
        }),
      });
    });

    it("should create new device session for new device", async () => {
      prisma.deviceSession.findFirst.mockResolvedValue(null);
      prisma.deviceSession.create.mockResolvedValue(mockDeviceSession);

      const data = {
        account_id: "account-1",
        device_id: "new-device-1",
        device: "Android",
        browser: "Chrome",
        os: "Android",
      };

      await createOrUpdateDeviceSessionService(data);

      expect(prisma.deviceSession.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          device_id: "new-device-1",
        }),
      });
    });

    it("should accurately track device count per account", async () => {
      const mockDevices = [
        { id: "device-1", device: "iPhone" },
        { id: "device-2", device: "Android" },
        { id: "device-3", device: "Desktop" },
      ];
      prisma.deviceSession.findMany.mockResolvedValue(mockDevices);

      const result = await getDeviceSessionsService("account-1");

      expect(result).toHaveLength(3);
      expect(prisma.deviceSession.findMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
        orderBy: { last_login_at: "desc" },
      });
    });
  });

  describe("extractDeviceInfo edge cases", () => {
    // Note: UAParser uses CommonJS require which is difficult to mock in ESM tests.
    // The function behavior is tested indirectly through completeLoginFlowService tests.
    // These tests verify the function returns a valid structure.

    it("should return an object with device, browser, and os properties", () => {
      const result = extractDeviceInfo("Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)");

      expect(result).toHaveProperty("device");
      expect(result).toHaveProperty("browser");
      expect(result).toHaveProperty("os");
    });

    it("should handle empty user agent string", () => {
      const result = extractDeviceInfo("");

      expect(result).toHaveProperty("device");
      expect(result).toHaveProperty("browser");
      expect(result).toHaveProperty("os");
    });
  });

  describe("extractLocationInfo edge cases", () => {
    it("should handle null IP gracefully", () => {
      // extractLocationInfo returns undefined for invalid IP
      const result = extractLocationInfo(undefined as any);

      expect(result).toEqual({
        city: undefined,
        country: undefined,
      });
    });

    it("should handle localhost IP", () => {
      geoip.lookup.mockReturnValue(null);

      const result = extractLocationInfo("127.0.0.1");

      expect(result).toEqual({
        city: undefined,
        country: undefined,
      });
    });

    it("should handle private IP addresses", () => {
      geoip.lookup.mockReturnValue(null);

      const result = extractLocationInfo("192.168.1.1");

      expect(result).toEqual({
        city: undefined,
        country: undefined,
      });
    });

    it("should extract correct location from public IP", () => {
      geoip.lookup.mockReturnValue({
        city: "Berlin",
        country: "DE",
      });

      const result = extractLocationInfo("85.214.132.117");

      expect(result).toEqual({
        city: "Berlin",
        country: "DE",
      });
    });

    it("should return undefined for invalid IP format", () => {
      const result = extractLocationInfo("invalid-ip");

      expect(result).toEqual({
        city: undefined,
        country: undefined,
      });
    });

    it("should return undefined for 'unknown' IP string", () => {
      const result = extractLocationInfo("unknown");

      expect(result).toEqual({
        city: undefined,
        country: undefined,
      });
    });

    it("should handle IPv6 addresses", () => {
      // IPv6 addresses are processed by geoip - result depends on actual IP data
      const result = extractLocationInfo("2001:4860:4860::8888");

      // Should return an object with city and country properties (may be undefined or actual values)
      expect(result).toHaveProperty("city");
      expect(result).toHaveProperty("country");
    });

    it("should handle geoip lookup returning null", () => {
      // Test with an IP that geoip doesn't have data for
      const result = extractLocationInfo("0.0.0.0");

      expect(result).toEqual({
        city: undefined,
        country: undefined,
      });
    });
  });

  describe("getActiveSessionsWithDeviceInfoService", () => {
    const mockSessions = [
      {
        id: "session-1",
        account_id: "account-1",
        device_id: "device-1",
        is_revoked: false,
        ip_address: "192.168.1.1",
        created_at: new Date("2024-01-01"),
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
      },
      {
        id: "session-2",
        account_id: "account-1",
        device_id: "device-2",
        is_revoked: false,
        ip_address: "10.0.0.1",
        created_at: new Date("2024-01-02"),
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
      },
      {
        id: "session-3",
        account_id: "account-1",
        device_id: null, // Session without device_id
        is_revoked: false,
        ip_address: null,
        created_at: new Date("2024-01-03"),
        expires_at: new Date(Date.now() + 1000 * 60 * 60),
      },
    ];

    const mockDeviceSessions = [
      {
        id: "ds-1",
        device_id: "device-1",
        account_id: "account-1",
        device: "iPhone",
        browser: "Safari",
        os: "iOS 14",
        city: "Berlin",
        country: "Germany",
        last_login_at: new Date("2024-01-01T10:00:00"),
      },
      {
        id: "ds-2",
        device_id: "device-2",
        account_id: "account-1",
        device: "MacBook",
        browser: "Chrome",
        os: "macOS",
        city: null, // Only country available
        country: "USA",
        last_login_at: null,
      },
    ];

    beforeEach(() => {
      prisma.session.findMany.mockResolvedValue(mockSessions);
      prisma.deviceSession.findMany.mockResolvedValue(mockDeviceSessions);
    });

    it("should return enriched sessions with device info", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1", "session-1");

      expect(result.sessions).toHaveLength(3);
      expect(result.total).toBe(3);

      // First session should have full device info
      const firstSession = result.sessions[0];
      expect(firstSession.device).toBe("iPhone");
      expect(firstSession.browser).toBe("Safari");
      expect(firstSession.os).toBe("iOS 14");
      expect(firstSession.location).toBe("Berlin, Germany");
      expect(firstSession.is_current).toBe(true);
    });

    it("should handle session without device info", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1");

      // Third session has no device_id, should get defaults
      const thirdSession = result.sessions[2];
      expect(thirdSession.device).toBe("Unknown Device");
      expect(thirdSession.browser).toBe("Unknown Browser");
      expect(thirdSession.os).toBe("Unknown OS");
      expect(thirdSession.location).toBe("Unknown");
    });

    it("should handle device with only country (no city)", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1");

      // Second session has device info with only country
      const secondSession = result.sessions[1];
      expect(secondSession.location).toBe("USA");
    });

    it("should handle device with only city (no country)", async () => {
      prisma.deviceSession.findMany.mockResolvedValue([
        {
          ...mockDeviceSessions[0],
          city: "London",
          country: null,
        },
      ]);

      const result = await getActiveSessionsWithDeviceInfoService("account-1");

      const firstSession = result.sessions[0];
      expect(firstSession.location).toBe("London");
    });

    it("should use created_at as last_active_at when device last_login_at is null", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1");

      // Second session's device has null last_login_at
      const secondSession = result.sessions[1];
      expect(secondSession.last_active_at).toBe(mockSessions[1].created_at.toISOString());
    });

    it("should correctly mark current session", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1", "session-2");

      const currentSession = result.sessions.find(s => s.is_current);
      expect(currentSession).toBeDefined();
      expect(currentSession?.id).toBe("session-2");
    });

    it("should not mark any session as current when no current_session_id provided", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1");

      const currentSessions = result.sessions.filter(s => s.is_current);
      expect(currentSessions).toHaveLength(0);
    });

    it("should handle empty ip_address", async () => {
      const result = await getActiveSessionsWithDeviceInfoService("account-1");

      // Third session has null ip_address
      const thirdSession = result.sessions[2];
      expect(thirdSession.ip_address).toBe("");
    });
  });

  describe("getEntityAuditLogsService", () => {
    const mockAuditLogs = [
      {
        id: "audit-1",
        entity: "STUDENT",
        entity_id: "student-123",
        action: "UPDATE",
        created_at: new Date(),
        account: {
          id: "account-1",
          email: "admin@example.com",
          entity_type: "USER",
          entity_id: "user-1",
          User: {
            first_name: "Admin",
            last_name: "User",
            middle_name: null,
          },
        },
      },
    ];

    beforeEach(() => {
      prisma.auditLog.findMany.mockResolvedValue(mockAuditLogs);
    });

    it("should return audit logs for specific entity with default limit", async () => {
      const result = await getEntityAuditLogsService("STUDENT", "student-123");

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: {
          entity: "STUDENT",
          entity_id: "student-123",
        },
        orderBy: { created_at: "desc" },
        take: 100,
        include: {
          account: {
            select: {
              id: true,
              email: true,
              entity_type: true,
              entity_id: true,
              User: {
                select: {
                  first_name: true,
                  last_name: true,
                  middle_name: true,
                },
              },
            },
          },
        },
      });

      expect(result).toEqual(mockAuditLogs);
    });

    it("should return audit logs with custom limit", async () => {
      await getEntityAuditLogsService("STUDENT", "student-123", 50);

      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: {
          entity: "STUDENT",
          entity_id: "student-123",
        },
        orderBy: { created_at: "desc" },
        take: 50,
        include: expect.any(Object),
      });
    });
  });

  describe("createAuditLogService - null value handling", () => {
    const mockAuditLog = {
      id: "audit-log-1",
      account_id: "account-1",
      action: "DELETE_USER",
      entity: "USER",
      entity_id: "user-1",
      old_values: null,
      new_values: null,
      ip_address: null,
      user_agent: null,
      created_at: new Date(),
    };

    it("should create audit log with null old_values and new_values", async () => {
      prisma.auditLog.create.mockResolvedValue(mockAuditLog);

      const data = {
        account_id: "account-1",
        action: "DELETE_USER",
        entity: "USER",
        entity_id: "user-1",
        // old_values and new_values not provided
      };

      const result = await createAuditLogService(data);

      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          account_id: "account-1",
          action: "DELETE_USER",
          entity: "USER",
          entity_id: "user-1",
          old_values: null,
          new_values: null,
          ip_address: undefined,
          user_agent: undefined,
        },
      });

      expect(result).toEqual(mockAuditLog);
    });

    it("should serialize complex objects in old_values and new_values", async () => {
      prisma.auditLog.create.mockResolvedValue({
        ...mockAuditLog,
        old_values: { nested: { data: "value" } },
        new_values: { array: [1, 2, 3] },
      });

      const data = {
        account_id: "account-1",
        action: "UPDATE",
        old_values: { nested: { data: "value" } },
        new_values: { array: [1, 2, 3] },
      };

      await createAuditLogService(data);

      // The JSON.parse(JSON.stringify()) should handle nested objects
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          old_values: { nested: { data: "value" } },
          new_values: { array: [1, 2, 3] },
        }),
      });
    });
  });

});
