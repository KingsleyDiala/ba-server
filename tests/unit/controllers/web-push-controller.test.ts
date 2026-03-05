import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import type { Request, Response } from "express";

// ---------------------------------------------------------------------------
// Mocks — must be declared BEFORE importing the module under test
// ---------------------------------------------------------------------------

const mockGetVapidPublicKey = jest.fn<() => string | null>();

jest.unstable_mockModule("../../../src/services/web-push-service.js", () => ({
  __esModule: true,
  getVapidPublicKey: mockGetVapidPublicKey,
  sendWebPushNotification: jest.fn(),
  sendWebPushToAccount: jest.fn(),
}));

const mockCreateOrUpdateWebPushSubscription = jest.fn<() => Promise<void>>();
const mockDeactivateWebPushSubscription = jest.fn<() => Promise<void>>();

jest.unstable_mockModule("../../../src/services/db/auth/web-push-subscription-service.js", () => ({
  __esModule: true,
  createOrUpdateWebPushSubscription: mockCreateOrUpdateWebPushSubscription,
  deactivateWebPushSubscription: mockDeactivateWebPushSubscription,
  deactivateAllWebPushSubscriptions: jest.fn(),
  deactivateOrphanedWebPushSubscriptions: jest.fn(),
}));

const mockCreateAuditLogService = jest.fn<() => Promise<void>>();

jest.unstable_mockModule("../../../src/services/db/auth/session-service.js", () => ({
  __esModule: true,
  createAuditLogService: mockCreateAuditLogService,
  extractDeviceInfo: jest.fn(),
  extractLocationInfo: jest.fn(),
  completeLoginFlowService: jest.fn(),
  getActiveSessionsService: jest.fn(),
  revokeSessionService: jest.fn(),
  revokeAllSessionsService: jest.fn(),
}));

jest.unstable_mockModule("../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    security: jest.fn(),
  },
}));

jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    auth: {
      webPushSubscribed: () => "Web push subscription created successfully",
      webPushUnsubscribed: () => "Web push subscription removed successfully",
    },
  })),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: (key: string) => `Success: ${key}`,
    tError: (key: string) => `Error: ${key}`,
  })),
}));

jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: Function) => fn),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildReq(overrides: Partial<Request> = {}): Partial<Request> {
  return {
    body: {},
    account: { id: "account-123" } as any,
    ip: "127.0.0.1",
    get: jest.fn((header: string) => {
      if (header === "User-Agent") return "TestAgent/1.0";
      return undefined;
    }) as any,
    ...overrides,
  };
}

function buildRes(): { res: Partial<Response>; statusMock: jest.Mock; jsonMock: jest.Mock } {
  const jsonMock = jest.fn<() => void>().mockReturnThis() as any;
  const statusMock = jest.fn<(code: number) => any>().mockReturnThis() as any;
  const res: Partial<Response> = { status: statusMock, json: jsonMock } as any;
  statusMock.mockReturnValue(res);
  return { res, statusMock, jsonMock };
}

const VALID_ENDPOINT = "https://fcm.googleapis.com/fcm/send/test-subscription-endpoint";
const VALID_P256DH = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlqHgx9slofq0fLQ"; // 64+ chars
const VALID_AUTH = "auth-key-value"; // 14 chars

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("Web Push Controller", () => {
  let getVapidKey: Function;
  let subscribe: Function;
  let unsubscribe: Function;

  beforeAll(async () => {
    const mod = await import("../../../src/controllers/web-push-controller.js");
    getVapidKey = mod.getVapidKey;
    subscribe = mod.subscribe;
    unsubscribe = mod.unsubscribe;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateOrUpdateWebPushSubscription.mockResolvedValue(undefined as any);
    mockDeactivateWebPushSubscription.mockResolvedValue(undefined as any);
    mockCreateAuditLogService.mockResolvedValue(undefined as any);
  });

  // =========================================================================
  // GET /api/v1/web-push/vapid-key
  // =========================================================================

  describe("getVapidKey", () => {
    it("returns the VAPID public key when configured", async () => {
      mockGetVapidPublicKey.mockReturnValue("test-vapid-public-key");
      const req = buildReq();
      const { res, statusMock, jsonMock } = buildRes();

      await getVapidKey(req, res);

      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith({
        success: true,
        data: { publicKey: "test-vapid-public-key" },
      });
    });

    it("throws BadRequestError when VAPID key is not configured", async () => {
      mockGetVapidPublicKey.mockReturnValue(null);
      const req = buildReq();
      const { res } = buildRes();

      await expect(getVapidKey(req, res)).rejects.toThrow();
    });

    it("throws BadRequestError when VAPID key is empty string", async () => {
      mockGetVapidPublicKey.mockReturnValue("");
      const req = buildReq();
      const { res } = buildRes();

      await expect(getVapidKey(req, res)).rejects.toThrow();
    });
  });

  // =========================================================================
  // POST /api/v1/web-push/subscribe
  // =========================================================================

  describe("subscribe", () => {
    it("creates a subscription and returns 200 on valid input", async () => {
      const req = buildReq({
        body: {
          endpoint: VALID_ENDPOINT,
          keys: { p256dh: VALID_P256DH, auth: VALID_AUTH },
        },
      });
      const { res, statusMock, jsonMock } = buildRes();

      await subscribe(req, res);

      expect(mockCreateOrUpdateWebPushSubscription).toHaveBeenCalledWith({
        accountId: "account-123",
        endpoint: VALID_ENDPOINT,
        p256dh: VALID_P256DH,
        auth: VALID_AUTH,
        userAgent: "TestAgent/1.0",
      });
      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ success: true })
      );
    });

    it("creates an audit log entry after successful subscription", async () => {
      const req = buildReq({
        body: {
          endpoint: VALID_ENDPOINT,
          keys: { p256dh: VALID_P256DH, auth: VALID_AUTH },
        },
      });
      const { res } = buildRes();

      await subscribe(req, res);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-123",
          action: "WEB_PUSH_SUBSCRIBED",
          entity: "Account",
        })
      );
    });

    it("truncates endpoint in audit log when longer than 80 characters", async () => {
      const longEndpoint = "https://fcm.googleapis.com/fcm/send/" + "x".repeat(100);
      const req = buildReq({
        body: {
          endpoint: longEndpoint,
          keys: { p256dh: VALID_P256DH, auth: VALID_AUTH },
        },
      });
      const { res } = buildRes();

      await subscribe(req, res);

      const auditCall = (mockCreateAuditLogService as jest.Mock).mock.calls[0][0] as any;
      expect(auditCall.new_values.endpoint).toHaveLength(83); // 80 chars + "..."
      expect(auditCall.new_values.endpoint).toMatch(/\.\.\.$/);
    });

    it("does not truncate endpoint in audit log when 80 characters or fewer", async () => {
      const shortEndpoint = "https://fcm.googleapis.com/fcm/send/short";
      const req = buildReq({
        body: {
          endpoint: shortEndpoint,
          keys: { p256dh: VALID_P256DH, auth: VALID_AUTH },
        },
      });
      const { res } = buildRes();

      await subscribe(req, res);

      const auditCall = (mockCreateAuditLogService as jest.Mock).mock.calls[0][0] as any;
      expect(auditCall.new_values.endpoint).toBe(shortEndpoint);
      expect(auditCall.new_values.endpoint).not.toMatch(/\.\.\.$/);
    });

    it("throws BadRequestError when endpoint is missing", async () => {
      const req = buildReq({
        body: { keys: { p256dh: VALID_P256DH, auth: VALID_AUTH } },
      });
      const { res } = buildRes();

      await expect(subscribe(req, res)).rejects.toThrow();
      expect(mockCreateOrUpdateWebPushSubscription).not.toHaveBeenCalled();
    });

    it("throws BadRequestError when endpoint is not a valid URL", async () => {
      const req = buildReq({
        body: {
          endpoint: "not-a-url",
          keys: { p256dh: VALID_P256DH, auth: VALID_AUTH },
        },
      });
      const { res } = buildRes();

      await expect(subscribe(req, res)).rejects.toThrow();
      expect(mockCreateOrUpdateWebPushSubscription).not.toHaveBeenCalled();
    });

    it("throws BadRequestError when keys are missing", async () => {
      const req = buildReq({
        body: { endpoint: VALID_ENDPOINT },
      });
      const { res } = buildRes();

      await expect(subscribe(req, res)).rejects.toThrow();
      expect(mockCreateOrUpdateWebPushSubscription).not.toHaveBeenCalled();
    });

    it("throws BadRequestError when p256dh key is too short", async () => {
      const req = buildReq({
        body: {
          endpoint: VALID_ENDPOINT,
          keys: { p256dh: "short", auth: VALID_AUTH },
        },
      });
      const { res } = buildRes();

      await expect(subscribe(req, res)).rejects.toThrow();
      expect(mockCreateOrUpdateWebPushSubscription).not.toHaveBeenCalled();
    });

    it("throws BadRequestError when auth key is too short", async () => {
      const req = buildReq({
        body: {
          endpoint: VALID_ENDPOINT,
          keys: { p256dh: VALID_P256DH, auth: "ab" },
        },
      });
      const { res } = buildRes();

      await expect(subscribe(req, res)).rejects.toThrow();
      expect(mockCreateOrUpdateWebPushSubscription).not.toHaveBeenCalled();
    });

    it("throws BadRequestError when body is empty", async () => {
      const req = buildReq({ body: {} });
      const { res } = buildRes();

      await expect(subscribe(req, res)).rejects.toThrow();
      expect(mockCreateOrUpdateWebPushSubscription).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // DELETE /api/v1/web-push/subscribe
  // =========================================================================

  describe("unsubscribe", () => {
    it("deactivates the subscription and returns 200 on valid input", async () => {
      const req = buildReq({
        body: { endpoint: VALID_ENDPOINT },
      });
      const { res, statusMock, jsonMock } = buildRes();

      await unsubscribe(req, res);

      expect(mockDeactivateWebPushSubscription).toHaveBeenCalledWith(
        "account-123",
        VALID_ENDPOINT
      );
      expect(statusMock).toHaveBeenCalledWith(200);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({ success: true })
      );
    });

    it("creates an audit log entry after successful unsubscription", async () => {
      const req = buildReq({
        body: { endpoint: VALID_ENDPOINT },
      });
      const { res } = buildRes();

      await unsubscribe(req, res);

      expect(mockCreateAuditLogService).toHaveBeenCalledWith(
        expect.objectContaining({
          account_id: "account-123",
          action: "WEB_PUSH_UNSUBSCRIBED",
          entity: "Account",
        })
      );
    });

    it("truncates endpoint in audit log when longer than 80 characters", async () => {
      const longEndpoint = "https://fcm.googleapis.com/fcm/send/" + "x".repeat(100);
      const req = buildReq({
        body: { endpoint: longEndpoint },
      });
      const { res } = buildRes();

      await unsubscribe(req, res);

      const auditCall = (mockCreateAuditLogService as jest.Mock).mock.calls[0][0] as any;
      expect(auditCall.new_values.endpoint).toHaveLength(83);
      expect(auditCall.new_values.endpoint).toMatch(/\.\.\.$/);
    });

    it("throws BadRequestError when endpoint is missing", async () => {
      const req = buildReq({ body: {} });
      const { res } = buildRes();

      await expect(unsubscribe(req, res)).rejects.toThrow();
      expect(mockDeactivateWebPushSubscription).not.toHaveBeenCalled();
    });

    it("throws BadRequestError when endpoint is not a valid URL", async () => {
      const req = buildReq({
        body: { endpoint: "not-a-url" },
      });
      const { res } = buildRes();

      await expect(unsubscribe(req, res)).rejects.toThrow();
      expect(mockDeactivateWebPushSubscription).not.toHaveBeenCalled();
    });
  });
});
