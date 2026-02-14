/**
 * Integration Tests: Instructor Mobile Settings Routes
 */

import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// ============================================================================
// Mock Control Flags
// ============================================================================

let mockAuthenticated = true;
let mockHasPermission = true;
let mockSettings = {
  id: "test-settings-id",
  instructor_id: "test-instructor-id",
  mobile_access_enabled: true,
  push_notifications_enabled: true,
  availability_self_edit: true,
  student_contact_visible: true,
  lesson_management_mode: "FULL",
  document_access_enabled: true,
  offline_caching_enabled: true,
  created_at: new Date(),
  updated_at: new Date(),
};
let mockSessions: any[] = [];
let mockLastLogin: string | null = null;
let mockRestrictions = {
  availability_self_edit: true,
  student_contact_visible: true,
  lesson_management_mode: "FULL",
  document_access_enabled: true,
  offline_caching_enabled: true,
};

// ============================================================================
// Mocks
// ============================================================================

jest.unstable_mockModule("@/middleware/account-auth-middleware.js", () => ({
  authenticateAccount: (_req: any, _res: any, next: any) => {
    if (!mockAuthenticated) {
      return _res.status(401).json({ success: false, message: "Unauthorized" });
    }
    _req.account = {
      id: "test-account-id",
      entity_id: "test-instructor-id",
      entity_type: "INSTRUCTOR",
      roles: [{ role: { name: "ADMIN" } }],
    };
    next();
  },
  authorizeAccountPermissions:
    (permission: string) => (_req: any, _res: any, next: any) => {
      if (!mockHasPermission) {
        return _res
          .status(403)
          .json({ success: false, message: "Forbidden" });
      }
      next();
    },
}));

jest.unstable_mockModule(
  "@/services/db/fahrschule/instructor-mobile-settings.js",
  () => ({
    getInstructorMobileSettings: jest.fn(() => Promise.resolve(mockSettings)),
    updateInstructorMobileSettings: jest.fn((_id: string, data: any) =>
      Promise.resolve({ ...mockSettings, ...data })
    ),
    isInstructorMobileAccessEnabled: jest.fn(() =>
      Promise.resolve(mockSettings.mobile_access_enabled)
    ),
    getInstructorMobileRestrictions: jest.fn(() =>
      Promise.resolve(mockRestrictions)
    ),
  })
);

jest.unstable_mockModule("@/services/db/auth/session-service.js", () => ({
  getActiveSessionsWithDeviceInfoService: jest.fn(() =>
    Promise.resolve({ sessions: mockSessions, total: mockSessions.length })
  ),
  revokeSessionService: jest.fn(() => Promise.resolve()),
}));

jest.unstable_mockModule("@/prismaClient.js", () => ({
  default: {
    account: {
      findFirst: jest.fn(() => Promise.resolve({ id: "test-account-id" })),
      findUnique: jest.fn(() => Promise.resolve({ id: "test-account-id" })),
      update: jest.fn(() => Promise.resolve({})),
    },
    loginLog: {
      findFirst: jest.fn(() =>
        Promise.resolve(
          mockLastLogin ? { timestamp: new Date(mockLastLogin) } : null
        )
      ),
    },
    instructorMobileSettings: {
      findUnique: jest.fn(() => Promise.resolve(mockSettings)),
      create: jest.fn(() => Promise.resolve(mockSettings)),
      update: jest.fn(({ data }: any) =>
        Promise.resolve({ ...mockSettings, ...data })
      ),
    },
  },
}));

jest.unstable_mockModule("@/middleware/auditLogMiddleware.js", () => ({
  default: () => (_req: any, _res: any, next: any) => next(),
}));

jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

jest.unstable_mockModule("@/utils/response-translation-helper.js", () => ({
  getLanguageFromReq: jest.fn(() => "de"),
  createResponseMessages: jest.fn(() => ({
    instructor: {
      mobileSettingsUpdated: () => "Mobile Einstellungen aktualisiert",
      mobileSessionsRevoked: () => "Alle mobilen Sitzungen beendet",
      mobileSessionRevoked: () => "Mobile Sitzung beendet",
    },
    error: {
      auth: {
        mobileAccessDisabled: () => "Mobiler Zugriff deaktiviert",
        mobileFeatureDisabled: () => "Funktion nicht verfügbar",
      },
      validation: {
        invalidValue: (field: string) => `Ungültiger Wert für ${field}`,
      },
    },
  })),
}));

jest.unstable_mockModule("@/middleware/appError.js", () => ({
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.statusCode = 400;
    }
  },
  ForbiddenError: class ForbiddenError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.statusCode = 403;
    }
  },
}));

// Dynamic imports after mocks
const { default: express } = await import("express");
const { default: request } = await import("supertest");

// Import the controller
const controller = await import(
  "@/controllers/fahrschule/instructorMobileSettingsController.js"
);

// Import middleware (top-level await)
const { authenticateAccount, authorizeAccountPermissions } = jest.mocked(
  await import("@/middleware/account-auth-middleware.js")
);

// Create a test app
function createTestApp() {
  const app = express();
  app.use(express.json());

  app.get(
    "/:instructorId/mobile-settings",
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
    controller.getMobileSettings
  );
  app.patch(
    "/:instructorId/mobile-settings",
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
    controller.updateMobileSettings
  );
  app.post(
    "/:instructorId/mobile-settings/revoke-all-sessions",
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
    controller.revokeAllMobileSessions
  );
  app.delete(
    "/:instructorId/mobile-settings/sessions/:sessionId",
    authenticateAccount,
    authorizeAccountPermissions("MANAGE_INSTRUCTOR_MOBILE_ACCESS"),
    controller.revokeMobileSession
  );
  app.get(
    "/:instructorId/mobile-restrictions",
    authenticateAccount,
    controller.getMobileRestrictions
  );

  return app;
}

// ============================================================================
// Tests
// ============================================================================

describe("Instructor Mobile Settings Routes", () => {
  let app: ReturnType<typeof express>;

  beforeEach(() => {
    mockAuthenticated = true;
    mockHasPermission = true;
    mockSettings = {
      id: "test-settings-id",
      instructor_id: "test-instructor-id",
      mobile_access_enabled: true,
      push_notifications_enabled: true,
      availability_self_edit: true,
      student_contact_visible: true,
      lesson_management_mode: "FULL",
      document_access_enabled: true,
      offline_caching_enabled: true,
      created_at: new Date(),
      updated_at: new Date(),
    };
    mockSessions = [];
    mockLastLogin = null;
    app = createTestApp();
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to mobile-settings", async () => {
      mockAuthenticated = false;
      const res = await request(app).get(
        "/test-instructor-id/mobile-settings"
      );
      expect(res.status).toBe(401);
    });

    it("should return 401 for unauthenticated requests to mobile-restrictions", async () => {
      mockAuthenticated = false;
      const res = await request(app).get(
        "/test-instructor-id/mobile-restrictions"
      );
      expect(res.status).toBe(401);
    });
  });

  describe("Authorization", () => {
    it("should return 403 without MANAGE_INSTRUCTOR_MOBILE_ACCESS permission for GET settings", async () => {
      mockHasPermission = false;
      const res = await request(app).get(
        "/test-instructor-id/mobile-settings"
      );
      expect(res.status).toBe(403);
    });

    it("should return 403 without MANAGE_INSTRUCTOR_MOBILE_ACCESS permission for PATCH settings", async () => {
      mockHasPermission = false;
      const res = await request(app)
        .patch("/test-instructor-id/mobile-settings")
        .send({ mobile_access_enabled: false });
      expect(res.status).toBe(403);
    });

    it("should return 403 without MANAGE_INSTRUCTOR_MOBILE_ACCESS permission for revoke-all-sessions", async () => {
      mockHasPermission = false;
      const res = await request(app).post(
        "/test-instructor-id/mobile-settings/revoke-all-sessions"
      );
      expect(res.status).toBe(403);
    });

    it("should return 403 without MANAGE_INSTRUCTOR_MOBILE_ACCESS permission for revoke session", async () => {
      mockHasPermission = false;
      const res = await request(app).delete(
        "/test-instructor-id/mobile-settings/sessions/some-session"
      );
      expect(res.status).toBe(403);
    });

    it("should allow mobile-restrictions endpoint without MANAGE permission (self-access)", async () => {
      mockHasPermission = false; // No MANAGE permission, but endpoint only needs auth
      const res = await request(app).get(
        "/test-instructor-id/mobile-restrictions"
      );
      expect(res.status).toBe(200);
    });
  });

  describe("GET /:instructorId/mobile-settings", () => {
    it("should return settings with sessions and last login", async () => {
      const res = await request(app).get(
        "/test-instructor-id/mobile-settings"
      );
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.settings).toBeDefined();
      expect(res.body.data.sessions).toBeDefined();
      expect(res.body.data.total_sessions).toBeDefined();
    });

    it("should return all default settings as true for new instructor", async () => {
      const res = await request(app).get(
        "/test-instructor-id/mobile-settings"
      );
      expect(res.status).toBe(200);
      expect(res.body.data.settings.mobile_access_enabled).toBe(true);
      expect(res.body.data.settings.push_notifications_enabled).toBe(true);
      expect(res.body.data.settings.availability_self_edit).toBe(true);
      expect(res.body.data.settings.student_contact_visible).toBe(true);
      expect(res.body.data.settings.lesson_management_mode).toBe("FULL");
    });
  });

  describe("PATCH /:instructorId/mobile-settings", () => {
    it("should update mobile settings", async () => {
      const res = await request(app)
        .patch("/test-instructor-id/mobile-settings")
        .send({ mobile_access_enabled: false });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("should accept multiple setting fields at once", async () => {
      const res = await request(app)
        .patch("/test-instructor-id/mobile-settings")
        .send({
          push_notifications_enabled: false,
          student_contact_visible: false,
        });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it("should accept lesson_management_mode update", async () => {
      const res = await request(app)
        .patch("/test-instructor-id/mobile-settings")
        .send({ lesson_management_mode: "READ_ONLY" });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("POST /:instructorId/mobile-settings/revoke-all-sessions", () => {
    it("should revoke all mobile sessions", async () => {
      const res = await request(app).post(
        "/test-instructor-id/mobile-settings/revoke-all-sessions"
      );
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("DELETE /:instructorId/mobile-settings/sessions/:sessionId", () => {
    it("should revoke a specific mobile session", async () => {
      const res = await request(app).delete(
        "/test-instructor-id/mobile-settings/sessions/some-session-id"
      );
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe("GET /:instructorId/mobile-restrictions", () => {
    it("should return restriction flags for the instructor", async () => {
      const res = await request(app).get(
        "/test-instructor-id/mobile-restrictions"
      );
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.availability_self_edit).toBeDefined();
    });

    it("should call the controller", async () => {
      const res = await request(app).get(
        "/test-instructor-id/mobile-restrictions"
      );
      expect(res.status).toBe(200);
    });
  });
});
