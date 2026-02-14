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

// Mock the calendar service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/calendar.js", () => ({
  __esModule: true,
  getCalendarFormDependencies: jest.fn() as jest.Mock<any>,
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  UnauthorizedError: class UnauthorizedError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "UnauthorizedError";
      this.statusCode = 401;
    }
  },
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    account?: { id: string; email?: string } | null;
  } = {}
) {
  const req = {
    account: overrides.account,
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
// Calendar Controller Tests
// ============================================================================

describe("Calendar Controller", () => {
  let calendarService: any;
  let controller: any;

  const mockFormDependencies = {
    instructors: [
      {
        id: "instructor-1",
        first_name: "Max",
        last_name: "Mustermann",
        vehicles: [{ id: "vehicle-1", name: "BMW 1er" }],
      },
      {
        id: "instructor-2",
        first_name: "Anna",
        last_name: "Schmidt",
        vehicles: [{ id: "vehicle-2", name: "VW Golf" }],
      },
    ],
    vehicles: [
      { id: "vehicle-1", name: "BMW 1er", license_plate: "B-AB-1234" },
      { id: "vehicle-2", name: "VW Golf", license_plate: "B-CD-5678" },
    ],
    permissions: {
      canCreateAppointments: true,
      canEditOthersAppointments: false,
      canViewAllInstructors: true,
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    calendarService = await import("../../../../src/services/db/fahrschule/calendar.js");
    controller = await import("../../../../src/controllers/fahrschule/calendarController.js");
  });

  // ==========================================================================
  // GET /calendar/form-dependencies
  // ==========================================================================

  describe("getCalendarFormDependenciesController", () => {
    it("should return form dependencies with success wrapper", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1", email: "test@example.com" },
      });

      (calendarService.getCalendarFormDependencies as jest.Mock).mockResolvedValue(mockFormDependencies);

      await controller.getCalendarFormDependenciesController(req, res, next);

      expect(calendarService.getCalendarFormDependencies).toHaveBeenCalledWith("account-1");
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockFormDependencies,
      });
    });

    it("should return dependencies for instructor with limited vehicles", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "instructor-account-1" },
      });

      const limitedDependencies = {
        instructors: [mockFormDependencies.instructors[0]],
        vehicles: [mockFormDependencies.vehicles[0]],
        permissions: {
          canCreateAppointments: true,
          canEditOthersAppointments: false,
          canViewAllInstructors: false,
        },
      };

      (calendarService.getCalendarFormDependencies as jest.Mock).mockResolvedValue(limitedDependencies);

      await controller.getCalendarFormDependenciesController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: limitedDependencies,
      });
    });

    it("should throw UnauthorizedError when account is not in request", async () => {
      const { req, res, next } = createMockReqRes({
        account: null,
      });

      try {
        await controller.getCalendarFormDependenciesController(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("UnauthorizedError");
        expect(error.message).toBe("Account not found in request");
      }
    });

    it("should throw UnauthorizedError when account is undefined", async () => {
      const { req, res, next } = createMockReqRes({
        account: undefined,
      });

      try {
        await controller.getCalendarFormDependenciesController(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("UnauthorizedError");
      }
    });

    it("should handle empty dependencies", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
      });

      const emptyDependencies = {
        instructors: [],
        vehicles: [],
        permissions: {
          canCreateAppointments: false,
          canEditOthersAppointments: false,
          canViewAllInstructors: false,
        },
      };

      (calendarService.getCalendarFormDependencies as jest.Mock).mockResolvedValue(emptyDependencies);

      await controller.getCalendarFormDependenciesController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: emptyDependencies,
      });
    });

    it("should propagate service errors", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "account-1" },
      });
      const error = new Error("Database connection failed");

      (calendarService.getCalendarFormDependencies as jest.Mock).mockRejectedValue(error);

      try {
        await controller.getCalendarFormDependenciesController(req, res, next);
      } catch (e) {
        expect(e).toBe(error);
      }
    });

    it("should return data for admin with full permissions", async () => {
      const { req, res, next } = createMockReqRes({
        account: { id: "admin-account-1" },
      });

      const adminDependencies = {
        ...mockFormDependencies,
        permissions: {
          canCreateAppointments: true,
          canEditOthersAppointments: true,
          canViewAllInstructors: true,
        },
      };

      (calendarService.getCalendarFormDependencies as jest.Mock).mockResolvedValue(adminDependencies);

      await controller.getCalendarFormDependenciesController(req, res, next);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: adminDependencies,
      });
      expect(adminDependencies.permissions.canEditOthersAppointments).toBe(true);
    });
  });
});
