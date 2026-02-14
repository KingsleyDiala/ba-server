import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import type { Request, Response, NextFunction } from "express";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock the booking settings service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/instructorBookingSettings.js", () => ({
  __esModule: true,
  getOrCreateSettings: jest.fn() as jest.Mock<any>,
  updateSettings: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    error: {
      general: (key: string) => `Fehler: ${key}`,
    },
    general: {
      dataSaved: () => "Daten gespeichert",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
    headers: { "accept-language": "de" },
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Booking Settings Controller Tests
// ============================================================================

describe("Booking Settings Controller", () => {
  let bookingSettingsService: any;
  let controller: any;

  const mockSettings = {
    id: "settings-1",
    instructor_id: "instructor-1",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 2,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    bookingSettingsService = await import(
      "../../../../src/services/db/fahrschule/instructorBookingSettings.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/bookingSettingsController.js"
    );
  });

  // ==========================================================================
  // GET /instructors/:instructorId/booking-settings
  // ==========================================================================

  describe("getBookingSettings", () => {
    it("should return booking settings with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
      });

      (bookingSettingsService.getOrCreateSettings as jest.Mock).mockResolvedValue(mockSettings);

      await controller.getBookingSettings(req, res, next);

      expect(bookingSettingsService.getOrCreateSettings).toHaveBeenCalledWith("instructor-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockSettings,
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("should return 400 when instructorId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.getBookingSettings(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Fehler: instructor_id_required",
      });
      expect(bookingSettingsService.getOrCreateSettings).not.toHaveBeenCalled();
    });

    it("should create default settings if none exist", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "new-instructor" },
      });

      const defaultSettings = {
        ...mockSettings,
        instructor_id: "new-instructor",
      };

      (bookingSettingsService.getOrCreateSettings as jest.Mock).mockResolvedValue(defaultSettings);

      await controller.getBookingSettings(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: defaultSettings,
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
      });
      const error = new Error("Database error");

      (bookingSettingsService.getOrCreateSettings as jest.Mock).mockRejectedValue(error);

      await controller.getBookingSettings(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /instructors/:instructorId/booking-settings
  // ==========================================================================

  describe("patchBookingSettings", () => {
    it("should update booking settings and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          auto_approve: true,
          request_expiry_hours: 48,
          booking_window_days: 21,
          min_notice_hours: 4,
        },
      });

      const updatedSettings = {
        ...mockSettings,
        auto_approve: true,
        request_expiry_hours: 48,
        booking_window_days: 21,
        min_notice_hours: 4,
      };

      (bookingSettingsService.updateSettings as jest.Mock).mockResolvedValue(updatedSettings);

      await controller.patchBookingSettings(req, res, next);

      expect(bookingSettingsService.updateSettings).toHaveBeenCalledWith("instructor-1", {
        auto_approve: true,
        request_expiry_hours: 48,
        booking_window_days: 21,
        min_notice_hours: 4,
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Daten gespeichert",
        data: updatedSettings,
      });
    });

    it("should return 400 when instructorId is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: { auto_approve: true },
      });

      await controller.patchBookingSettings(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Fehler: instructor_id_required",
      });
      expect(bookingSettingsService.updateSettings).not.toHaveBeenCalled();
    });

    it("should update partial settings", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: { auto_approve: true },
      });

      const updatedSettings = { ...mockSettings, auto_approve: true };

      (bookingSettingsService.updateSettings as jest.Mock).mockResolvedValue(updatedSettings);

      await controller.patchBookingSettings(req, res, next);

      expect(bookingSettingsService.updateSettings).toHaveBeenCalledWith("instructor-1", {
        auto_approve: true,
        request_expiry_hours: undefined,
        booking_window_days: undefined,
        min_notice_hours: undefined,
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: { auto_approve: true },
      });
      const error = new Error("Database error");

      (bookingSettingsService.updateSettings as jest.Mock).mockRejectedValue(error);

      await controller.patchBookingSettings(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
