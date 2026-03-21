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
  default: jest.fn((fn) => fn),
}));

// Mock the available slots service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/availableSlots.js", () => ({
  __esModule: true,
  getAvailableSlotsForDate: jest.fn() as jest.Mock<any>,
  getAvailableSlotsForRange: jest.fn() as jest.Mock<any>,
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  addDays: jest.fn((date: Date, days: number) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }),
  startOfDay: jest.fn((date: Date) => {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
  }),
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    general: {
      dataSaved: () => "Data saved successfully",
    },
    error: {
      general: (key: string) => `Error: ${key}`,
    },
  })),
}));

// Helper to create mock request/response
function createMockReqRes(overrides: {
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: Record<string, any>;
} = {}) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
    body: overrides.body || {},
    ip: "127.0.0.1",
    get: jest.fn().mockReturnValue("test-user-agent"),
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

// ============================================================================
// Available Slots Controller Tests
// ============================================================================

describe("Available Slots Controller", () => {
  let slotsService: any;
  let controller: any;

  const mockSlots = [
    { start: "09:00", end: "10:00", available: true },
    { start: "10:00", end: "11:00", available: true },
    { start: "11:00", end: "12:00", available: false },
    { start: "14:00", end: "15:00", available: true },
  ];

  const mockDaysWithSlots = [
    {
      date: "2025-01-20",
      day: "Monday",
      slots: mockSlots,
    },
    {
      date: "2025-01-21",
      day: "Tuesday",
      slots: mockSlots,
    },
  ];

  const mockSettings = {
    booking_window_days: 14,
    min_notice_hours: 24,
    auto_approve: false,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    slotsService = await import("../../../../src/services/db/fahrschule/availableSlots.js");
    controller = await import("../../../../src/controllers/fahrschule/availableSlotsController.js");
  });

  // ==========================================================================
  // getAvailableSlots
  // ==========================================================================

  describe("getAvailableSlots", () => {
    it("should return available slots for a specific date", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: { date: "2025-01-20" },
      });

      (slotsService.getAvailableSlotsForDate as jest.Mock<any>).mockResolvedValue(mockSlots);

      await controller.getAvailableSlots(req, res, next);

      expect(slotsService.getAvailableSlotsForDate).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Date)
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: {
          date: "2025-01-20",
          slots: mockSlots,
        },
      });
    });

    it("should return available slots for a date range", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: {
          start_date: "2025-01-20",
          end_date: "2025-01-27",
        },
      });

      (slotsService.getAvailableSlotsForRange as jest.Mock<any>).mockResolvedValue({
        days: mockDaysWithSlots,
        settings: mockSettings,
      });

      await controller.getAvailableSlots(req, res, next);

      expect(slotsService.getAvailableSlotsForRange).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Date),
        expect.any(Date)
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        instructor_id: "instructor-1",
        data: mockDaysWithSlots,
        settings: mockSettings,
      });
    });

    it("should use default date range when no dates provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: {},
      });

      (slotsService.getAvailableSlotsForRange as jest.Mock<any>).mockResolvedValue({
        days: mockDaysWithSlots,
        settings: mockSettings,
      });

      await controller.getAvailableSlots(req, res, next);

      expect(slotsService.getAvailableSlotsForRange).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Date),
        expect.any(Date)
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should return 400 when instructor ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        query: { date: "2025-01-20" },
      });

      await controller.getAvailableSlots(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("instructor_id_required"),
      });
    });

    it("should call next on service error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: { date: "2025-01-20" },
      });

      const error = new Error("Database error");
      (slotsService.getAvailableSlotsForDate as jest.Mock<any>).mockRejectedValue(error);

      await controller.getAvailableSlots(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should return empty slots array when no slots available", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: { date: "2025-01-20" },
      });

      (slotsService.getAvailableSlotsForDate as jest.Mock<any>).mockResolvedValue([]);

      await controller.getAvailableSlots(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: {
          date: "2025-01-20",
          slots: [],
        },
      });
    });

    it("should handle range query when only start_date is provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: { start_date: "2025-01-20" },
      });

      (slotsService.getAvailableSlotsForRange as jest.Mock<any>).mockResolvedValue({
        days: [],
        settings: mockSettings,
      });

      await controller.getAvailableSlots(req, res, next);

      expect(slotsService.getAvailableSlotsForRange).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Date),
        expect.any(Date)
      );
    });
  });
});
