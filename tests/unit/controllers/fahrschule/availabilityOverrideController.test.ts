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

// Mock the availability override service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/availabilityOverride.js", () => ({
  __esModule: true,
  getOverrides: jest.fn() as jest.Mock<any>,
  getOverrideById: jest.fn() as jest.Mock<any>,
  createOverride: jest.fn() as jest.Mock<any>,
  createBulkOverrides: jest.fn() as jest.Mock<any>,
  updateOverride: jest.fn() as jest.Mock<any>,
  deleteOverride: jest.fn() as jest.Mock<any>,
  checkConflictsForDates: jest.fn() as jest.Mock<any>,
}));

// Mock translation helpers
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    general: {
      dataSaved: () => "Data saved successfully",
      dataDeleted: () => "Data deleted successfully",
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
// Availability Override Controller Tests
// ============================================================================

describe("Availability Override Controller", () => {
  let overrideService: any;
  let controller: any;

  const mockOverride = {
    id: "override-1",
    instructor_id: "instructor-1",
    date: new Date("2025-01-20"),
    type: "BLOCK",
    block_reason: "VACATION",
    from_time: null,
    till_time: null,
    reason: "Annual leave",
    created_at: new Date(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    overrideService = await import(
      "../../../../src/services/db/fahrschule/availabilityOverride.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/availabilityOverrideController.js"
    );
  });

  // ==========================================================================
  // getAvailabilityOverrides
  // ==========================================================================

  describe("getAvailabilityOverrides", () => {
    it("should return overrides for instructor within date range", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: {
          start_date: "2025-01-01",
          end_date: "2025-01-31",
        },
      });

      const mockOverrides = [mockOverride, { ...mockOverride, id: "override-2" }];
      (overrideService.getOverrides as jest.Mock<any>).mockResolvedValue(mockOverrides);

      await controller.getAvailabilityOverrides(req, res, next);

      expect(overrideService.getOverrides).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Date),
        expect.any(Date)
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockOverrides,
      });
    });

    it("should use default date range when no dates provided", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: {},
      });

      (overrideService.getOverrides as jest.Mock<any>).mockResolvedValue([]);

      await controller.getAvailabilityOverrides(req, res, next);

      expect(overrideService.getOverrides).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Date),
        expect.any(Date)
      );
    });

    it("should return 400 when instructor ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        query: {},
      });

      await controller.getAvailabilityOverrides(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("instructor_id_required"),
      });
    });

    it("should call next on service error", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        query: {},
      });

      const error = new Error("Database error");
      (overrideService.getOverrides as jest.Mock<any>).mockRejectedValue(error);

      await controller.getAvailabilityOverrides(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // getAvailabilityOverride
  // ==========================================================================

  describe("getAvailabilityOverride", () => {
    it("should return a single override by ID", async () => {
      const { req, res, next } = createMockReqRes({
        params: { overrideId: "override-1" },
      });

      (overrideService.getOverrideById as jest.Mock<any>).mockResolvedValue(mockOverride);

      await controller.getAvailabilityOverride(req, res, next);

      expect(overrideService.getOverrideById).toHaveBeenCalledWith("override-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockOverride,
      });
    });

    it("should return 400 when override ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.getAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("override_id_required"),
      });
    });

    it("should return 404 when override not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { overrideId: "non-existent" },
      });

      (overrideService.getOverrideById as jest.Mock<any>).mockResolvedValue(null);

      await controller.getAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("override_not_found"),
      });
    });
  });

  // ==========================================================================
  // createAvailabilityOverride
  // ==========================================================================

  describe("createAvailabilityOverride", () => {
    it("should create a full day block override", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          date: "2025-01-20",
          type: "BLOCK",
          block_reason: "VACATION",
          reason: "Annual leave",
        },
      });

      (overrideService.createOverride as jest.Mock<any>).mockResolvedValue(mockOverride);

      await controller.createAvailabilityOverride(req, res, next);

      expect(overrideService.createOverride).toHaveBeenCalledWith({
        instructor_id: "instructor-1",
        date: expect.any(Date),
        type: "BLOCK",
        block_reason: "VACATION",
        from_time: undefined,
        till_time: undefined,
        reason: "Annual leave",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: mockOverride,
      });
    });

    it("should create a time slot block override", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          date: "2025-01-20",
          type: "BLOCK",
          block_reason: "LUNCH_BREAK",
          from_time: "12:00",
          till_time: "13:00",
        },
      });

      const timeSlotOverride = {
        ...mockOverride,
        block_reason: "LUNCH_BREAK",
        from_time: "12:00",
        till_time: "13:00",
      };

      (overrideService.createOverride as jest.Mock<any>).mockResolvedValue(timeSlotOverride);

      await controller.createAvailabilityOverride(req, res, next);

      expect(overrideService.createOverride).toHaveBeenCalledWith(
        expect.objectContaining({
          from_time: "12:00",
          till_time: "13:00",
        })
      );
      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("should create an addition override", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          date: "2025-01-20",
          type: "ADDITION",
          from_time: "18:00",
          till_time: "20:00",
          reason: "Extra availability",
        },
      });

      const additionOverride = {
        ...mockOverride,
        type: "ADDITION",
        block_reason: null,
        from_time: "18:00",
        till_time: "20:00",
        reason: "Extra availability",
      };

      (overrideService.createOverride as jest.Mock<any>).mockResolvedValue(additionOverride);

      await controller.createAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
    });

    it("should return 400 when instructor ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: {
          date: "2025-01-20",
          type: "BLOCK",
          block_reason: "VACATION",
        },
      });

      await controller.createAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 when override already exists", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          date: "2025-01-20",
          type: "BLOCK",
          block_reason: "VACATION",
        },
      });

      (overrideService.createOverride as jest.Mock<any>).mockRejectedValue(
        new Error("Override already exists for this date")
      );

      await controller.createAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });

    it("should return 409 when there is overlapping override", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          date: "2025-01-20",
          type: "BLOCK",
          block_reason: "LUNCH_BREAK",
          from_time: "12:00",
          till_time: "13:00",
        },
      });

      (overrideService.createOverride as jest.Mock<any>).mockRejectedValue(
        new Error("overlapping time slot")
      );

      await controller.createAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  // ==========================================================================
  // createBulkAvailabilityOverrides
  // ==========================================================================

  describe("createBulkAvailabilityOverrides", () => {
    it("should create multiple overrides for multiple dates", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          dates: ["2025-01-20", "2025-01-21", "2025-01-22"],
          type: "BLOCK",
          block_reason: "VACATION",
          reason: "Holiday week",
        },
      });

      const bulkResult = {
        created: [
          { ...mockOverride, date: new Date("2025-01-20") },
          { ...mockOverride, id: "override-2", date: new Date("2025-01-21") },
          { ...mockOverride, id: "override-3", date: new Date("2025-01-22") },
        ],
        failed: [],
        rejectedRequestsCount: 0,
        deletedAdditionsCount: 0,
      };

      (overrideService.createBulkOverrides as jest.Mock<any>).mockResolvedValue(bulkResult);

      await controller.createBulkAvailabilityOverrides(req, res, next);

      expect(overrideService.createBulkOverrides).toHaveBeenCalledWith({
        instructor_id: "instructor-1",
        dates: expect.any(Array),
        type: "BLOCK",
        block_reason: "VACATION",
        from_time: undefined,
        till_time: undefined,
        reason: "Holiday week",
        recurrence: undefined,
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: expect.objectContaining({
          created_count: 3,
          failed_count: 0,
        }),
      });
    });

    it("should handle partial failures in bulk creation", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          dates: ["2025-01-20", "2025-01-21"],
          type: "BLOCK",
          block_reason: "VACATION",
        },
      });

      const bulkResult = {
        created: [{ ...mockOverride, date: new Date("2025-01-20") }],
        failed: [{ date: new Date("2025-01-21"), error: "Override already exists" }],
        rejectedRequestsCount: 1,
        deletedAdditionsCount: 0,
      };

      (overrideService.createBulkOverrides as jest.Mock<any>).mockResolvedValue(bulkResult);

      await controller.createBulkAvailabilityOverrides(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: expect.objectContaining({
          created_count: 1,
          failed_count: 1,
          rejected_requests_count: 1,
        }),
      });
    });

    it("should return 400 when instructor ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: {
          dates: ["2025-01-20"],
          type: "BLOCK",
          block_reason: "VACATION",
        },
      });

      await controller.createBulkAvailabilityOverrides(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when dates array is empty", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          dates: [],
          type: "BLOCK",
          block_reason: "VACATION",
        },
      });

      await controller.createBulkAvailabilityOverrides(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: expect.stringContaining("dates_required"),
      });
    });

    it("should return 400 when dates is not an array", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          dates: "2025-01-20",
          type: "BLOCK",
          block_reason: "VACATION",
        },
      });

      await controller.createBulkAvailabilityOverrides(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // ==========================================================================
  // patchAvailabilityOverride
  // ==========================================================================

  describe("patchAvailabilityOverride", () => {
    it("should update an override successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { overrideId: "override-1" },
        body: {
          block_reason: "SICK_LEAVE",
          reason: "Medical appointment",
        },
      });

      const updatedOverride = {
        ...mockOverride,
        block_reason: "SICK_LEAVE",
        reason: "Medical appointment",
      };

      (overrideService.updateOverride as jest.Mock<any>).mockResolvedValue(updatedOverride);

      await controller.patchAvailabilityOverride(req, res, next);

      expect(overrideService.updateOverride).toHaveBeenCalledWith(
        "override-1",
        expect.objectContaining({
          block_reason: "SICK_LEAVE",
          reason: "Medical appointment",
        })
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Data saved successfully",
        data: updatedOverride,
      });
    });

    it("should return 400 when override ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: { reason: "Updated reason" },
      });

      await controller.patchAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 404 when override not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { overrideId: "non-existent" },
        body: { reason: "Updated reason" },
      });

      (overrideService.updateOverride as jest.Mock<any>).mockResolvedValue(null);

      await controller.patchAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // deleteAvailabilityOverride
  // ==========================================================================

  describe("deleteAvailabilityOverride", () => {
    it("should delete an override successfully", async () => {
      const { req, res, next } = createMockReqRes({
        params: { overrideId: "override-1" },
      });

      (overrideService.deleteOverride as jest.Mock<any>).mockResolvedValue(true);

      await controller.deleteAvailabilityOverride(req, res, next);

      expect(overrideService.deleteOverride).toHaveBeenCalledWith("override-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Data deleted successfully",
      });
    });

    it("should return 400 when override ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
      });

      await controller.deleteAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 404 when override not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { overrideId: "non-existent" },
      });

      (overrideService.deleteOverride as jest.Mock<any>).mockResolvedValue(false);

      await controller.deleteAvailabilityOverride(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // ==========================================================================
  // checkAvailabilityConflicts
  // ==========================================================================

  describe("checkAvailabilityConflicts", () => {
    it("should return conflicts for specified dates", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: {
          dates: ["2025-01-20", "2025-01-21"],
        },
      });

      const mockConflicts = {
        "2025-01-20": {
          hasAppointments: true,
          hasRequests: false,
          appointments: [{ id: "apt-1", start: "09:00", end: "10:00" }],
          requests: [],
        },
        "2025-01-21": {
          hasAppointments: false,
          hasRequests: true,
          appointments: [],
          requests: [{ id: "req-1", requested_start: "10:00", requested_end: "11:00" }],
        },
      };

      (overrideService.checkConflictsForDates as jest.Mock<any>).mockResolvedValue(mockConflicts);

      await controller.checkAvailabilityConflicts(req, res, next);

      expect(overrideService.checkConflictsForDates).toHaveBeenCalledWith(
        "instructor-1",
        expect.any(Array)
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockConflicts,
      });
    });

    it("should return 400 when instructor ID is missing", async () => {
      const { req, res, next } = createMockReqRes({
        params: {},
        body: { dates: ["2025-01-20"] },
      });

      await controller.checkAvailabilityConflicts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 400 when dates array is empty", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: { dates: [] },
      });

      await controller.checkAvailabilityConflicts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return no conflicts when dates are free", async () => {
      const { req, res, next } = createMockReqRes({
        params: { instructorId: "instructor-1" },
        body: { dates: ["2025-01-25"] },
      });

      const noConflicts = {
        "2025-01-25": {
          hasAppointments: false,
          hasRequests: false,
          appointments: [],
          requests: [],
        },
      };

      (overrideService.checkConflictsForDates as jest.Mock<any>).mockResolvedValue(noConflicts);

      await controller.checkAvailabilityConflicts(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: noConflicts,
      });
    });
  });
});
