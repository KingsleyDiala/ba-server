/**
 * Instructor Routes Integration Tests
 *
 * Tests the instructor API endpoints for:
 * - CRUD operations on instructors
 * - Availability management (times, days, overrides)
 * - Booking settings
 * - Student/Vehicle assignments
 * - Cancellation requests
 * - Success rate tracking
 * - Permission-based access control
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-fileupload
jest.unstable_mockModule("express-fileupload", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock instructor controllers
const mockRegisterInstructor = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateInstructor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteInstructor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetInstructors = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetInstructor = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetAvailableVehicle = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetAvailability = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetAvailabilityDays = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetAppointments = jest.fn((req: any, res: any) => res.json([]));
const mockAssignStudents = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockUnassignStudent = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockAssignVehicles = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockUnassignVehicle = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetSuccessRate = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/instructorController.js", () => ({
  __esModule: true,
  registerInstructor: mockRegisterInstructor,
  updateInstructor: mockUpdateInstructor,
  deleteInstructor: mockDeleteInstructor,
  getInstructors: mockGetInstructors,
  getInstructor: mockGetInstructor,
  getAvailableVehicleController: mockGetAvailableVehicle,
  getAvailabilityController: mockGetAvailability,
  getInstructorAvailabilityDaysController: mockGetAvailabilityDays,
  getInstructorAppointmentsController: mockGetAppointments,
  assignStudentsToInstructorController: mockAssignStudents,
  unassignStudentFromInstructorController: mockUnassignStudent,
  assignVehiclesToInstructorController: mockAssignVehicles,
  unassignVehicleFromInstructorController: mockUnassignVehicle,
  getInstructorSuccessRateController: mockGetSuccessRate,
}));

// Mock booking settings controller
const mockGetBookingSettings = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockPatchBookingSettings = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/bookingSettingsController.js", () => ({
  __esModule: true,
  getBookingSettings: mockGetBookingSettings,
  patchBookingSettings: mockPatchBookingSettings,
}));

// Mock availability override controller
const mockGetOverrides = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetOverride = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCreateOverride = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockCreateBulkOverrides = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockPatchOverride = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteOverride = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockCheckConflicts = jest.fn((req: any, res: any) => res.json({ success: true, conflicts: [] }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/availabilityOverrideController.js", () => ({
  __esModule: true,
  getAvailabilityOverrides: mockGetOverrides,
  getAvailabilityOverride: mockGetOverride,
  createAvailabilityOverride: mockCreateOverride,
  createBulkAvailabilityOverrides: mockCreateBulkOverrides,
  patchAvailabilityOverride: mockPatchOverride,
  deleteAvailabilityOverride: mockDeleteOverride,
  checkAvailabilityConflicts: mockCheckConflicts,
}));

// Mock available slots controller
const mockGetAvailableSlots = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/availableSlotsController.js", () => ({
  __esModule: true,
  getAvailableSlots: mockGetAvailableSlots,
}));

// Mock cancellation requests controller
const mockGetCancellationRequests = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockApproveCancellation = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockRejectCancellation = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/studentLessonsController.js", () => ({
  __esModule: true,
  getInstructorCancellationRequestsHandler: mockGetCancellationRequests,
  approveCancellationRequestHandler: mockApproveCancellation,
  rejectCancellationRequestHandler: mockRejectCancellation,
}));

// Mock student-instructor request controller
jest.unstable_mockModule("../../../../src/controllers/fahrschule/studentInstructorRequestController.js", () => ({
  __esModule: true,
  getAvailableStudents: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  createRequest: jest.fn((req: any, res: any) => res.status(201).json({ success: true })),
  getIncoming: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  getOutgoing: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  getCounts: jest.fn((req: any, res: any) => res.json({ success: true, data: {} })),
  approve: jest.fn((req: any, res: any) => res.json({ success: true })),
  reject: jest.fn((req: any, res: any) => res.json({ success: true })),
  cancel: jest.fn((req: any, res: any) => res.json({ success: true })),
}));

// Mock instructor student note controller
jest.unstable_mockModule("../../../../src/controllers/fahrschule/instructorStudentNoteController.js", () => ({
  __esModule: true,
  getStudentNotesHandler: jest.fn((req: any, res: any) => res.json({ success: true, data: [] })),
  getStudentNotesCountHandler: jest.fn((req: any, res: any) => res.json({ success: true, count: 0 })),
  getNoteByIdHandler: jest.fn((req: any, res: any) => res.json({ success: true, data: {} })),
  createNoteHandler: jest.fn((req: any, res: any) => res.status(201).json({ success: true })),
  updateNoteHandler: jest.fn((req: any, res: any) => res.json({ success: true })),
  deleteNoteHandler: jest.fn((req: any, res: any) => res.json({ success: true })),
}));

// Mock instructor mobile settings controller
jest.unstable_mockModule("../../../../src/controllers/fahrschule/instructorMobileSettingsController.js", () => ({
  __esModule: true,
  getMobileSettings: jest.fn((req: any, res: any) => res.json({ success: true, data: {} })),
  updateMobileSettings: jest.fn((req: any, res: any) => res.json({ success: true })),
  revokeAllMobileSessions: jest.fn((req: any, res: any) => res.json({ success: true })),
  revokeMobileSession: jest.fn((req: any, res: any) => res.json({ success: true })),
  getMobileRestrictions: jest.fn((req: any, res: any) => res.json({ success: true, data: {} })),
}));

// Mock validators
jest.unstable_mockModule("../../../../src/middleware/validators/fahrschule/instructorValidationMiddleware.js", () => ({
  __esModule: true,
  createInstructorValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  updateInstructorValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  deleteInstructorValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../../src/middleware/validators/fahrschule/booking-settings-validation-middleware.js", () => ({
  __esModule: true,
  updateBookingSettingsValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../../src/middleware/validators/fahrschule/availability-override-validation-middleware.js", () => ({
  __esModule: true,
  createOverrideValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  updateOverrideValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  bulkCreateOverrideValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
}));

jest.unstable_mockModule("../../../../src/middleware/validators/fahrschule/validateExactFields.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock role service
jest.unstable_mockModule("../../../../src/services/db/auth/role-service.js", () => ({
  __esModule: true,
  hasAccountPermissions: jest.fn().mockResolvedValue(true),
}));

// Control flags
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
    permissions: ["READ_INSTRUCTORS", "CREATE_INSTRUCTORS", "UPDATE_INSTRUCTORS", "DELETE_INSTRUCTORS", "MANAGE_SCHEDULE", "BOOK_LESSONS", "CANCEL_LESSONS"],
    roles: [{ role: { name: "ADMIN" } }],
  };
  next();
});

const mockAuthorizePermissions = jest.fn(() => (req: any, res: any, next: any) => {
  if (!shouldAllowPermissions) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  authorizeAccountPermissions: mockAuthorizePermissions,
  requireEntityOwnerOrPermission: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Instructor Routes Integration Tests", () => {
  let app: express.Express;
  let instructorRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../../src/routes/fahrschule/instructorRoutes.js");
    instructorRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/instructors", instructorRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/fahrschule/instructors").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetInstructors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });
      const response = await request(app).get("/api/v1/fahrschule/instructors").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /instructors", () => {
    it("should get all instructors", async () => {
      const mockData = [
        { id: "inst-1", first_name: "Hans", last_name: "Fahrlehrer" },
        { id: "inst-2", first_name: "Maria", last_name: "Lehrerin" },
      ];
      mockGetInstructors.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors").expect(200);
      expect(response.body.data).toHaveLength(2);
    });

    it("should return 403 without READ_INSTRUCTORS permission", async () => {
      shouldAllowPermissions = false;
      await request(app).get("/api/v1/fahrschule/instructors").expect(403);
    });
  });

  describe("GET /instructors/:id", () => {
    it("should get a single instructor", async () => {
      mockGetInstructor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "inst-123", first_name: "Hans" } });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/inst-123").expect(200);
      expect(response.body.data.id).toBe("inst-123");
    });
  });

  describe("POST /instructors", () => {
    it("should create a new instructor", async () => {
      const instructorData = { first_name: "Hans", last_name: "Fahrlehrer", email: "hans@fahrschule.de" };
      mockRegisterInstructor.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "inst-new", ...instructorData } });
      });

      const response = await request(app).post("/api/v1/fahrschule/instructors").send(instructorData).expect(201);
      expect(response.body.data.first_name).toBe("Hans");
    });
  });

  describe("PATCH /instructors/:id", () => {
    it("should update an instructor", async () => {
      mockUpdateInstructor.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { id: "inst-123", first_name: "Updated" } });
      });

      const response = await request(app).patch("/api/v1/fahrschule/instructors/inst-123").send({ first_name: "Updated" }).expect(200);
      expect(response.body.data.first_name).toBe("Updated");
    });
  });

  describe("DELETE /instructors", () => {
    it("should delete instructors", async () => {
      mockDeleteInstructor.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).delete("/api/v1/fahrschule/instructors").send({ ids: ["inst-1"] }).expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Availability", () => {
    it("should get availability times", async () => {
      mockGetAvailability.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { monday: ["09:00-17:00"] } });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/availability/times/inst-123").expect(200);
      expect(response.body.data.monday).toBeDefined();
    });

    it("should get availability days", async () => {
      mockGetAvailabilityDays.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: ["2024-01-15", "2024-01-16"] });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/availability/days/inst-123").expect(200);
      expect(response.body.data).toHaveLength(2);
    });

    it("should get available vehicles", async () => {
      mockGetAvailableVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "vehicle-1" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/vehicles/availability/inst-123").expect(200);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe("Student/Vehicle Assignments", () => {
    it("should assign students to instructor", async () => {
      mockAssignStudents.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).post("/api/v1/fahrschule/instructors/inst-123/assign-students").send({ student_ids: ["student-1"] }).expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should unassign student from instructor", async () => {
      mockUnassignStudent.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).delete("/api/v1/fahrschule/instructors/inst-123/unassign-student/student-1").expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should assign vehicles to instructor", async () => {
      mockAssignVehicles.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).post("/api/v1/fahrschule/instructors/inst-123/assign-vehicles").send({ vehicle_ids: ["vehicle-1"] }).expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should unassign vehicle from instructor", async () => {
      mockUnassignVehicle.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).delete("/api/v1/fahrschule/instructors/inst-123/unassign-vehicle/vehicle-1").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Booking Settings", () => {
    it("should get booking settings", async () => {
      mockGetBookingSettings.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { min_notice_hours: 24 } });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/inst-123/booking-settings").expect(200);
      expect(response.body.data.min_notice_hours).toBe(24);
    });

    it("should update booking settings", async () => {
      mockPatchBookingSettings.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).patch("/api/v1/fahrschule/instructors/inst-123/booking-settings").send({ min_notice_hours: 48 }).expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Availability Overrides", () => {
    it("should get availability overrides", async () => {
      mockGetOverrides.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "override-1", type: "BLOCKED" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/inst-123/availability-overrides").expect(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should create availability override", async () => {
      mockCreateOverride.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "override-new" } });
      });

      const response = await request(app).post("/api/v1/fahrschule/instructors/inst-123/availability-overrides").send({ type: "BLOCKED", date: "2024-01-20" }).expect(201);
      expect(response.body.success).toBe(true);
    });

    it("should create bulk overrides", async () => {
      mockCreateBulkOverrides.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { count: 5 } });
      });

      const response = await request(app).post("/api/v1/fahrschule/instructors/inst-123/availability-overrides/bulk").send({ dates: ["2024-01-20", "2024-01-21"] }).expect(201);
      expect(response.body.data.count).toBe(5);
    });

    it("should check for conflicts", async () => {
      mockCheckConflicts.mockImplementation((req: any, res: any) => {
        res.json({ success: true, conflicts: [] });
      });

      const response = await request(app).post("/api/v1/fahrschule/instructors/inst-123/availability-overrides/check-conflicts").send({ date: "2024-01-20" }).expect(200);
      expect(response.body.conflicts).toHaveLength(0);
    });

    it("should delete override", async () => {
      mockDeleteOverride.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).delete("/api/v1/fahrschule/instructors/inst-123/availability-overrides/override-1").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Available Slots", () => {
    it("should get available slots", async () => {
      mockGetAvailableSlots.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ start: "09:00", end: "10:30" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/inst-123/available-slots?date=2024-01-20").expect(200);
      expect(response.body.data).toHaveLength(1);
    });
  });

  describe("Cancellation Requests", () => {
    it("should get cancellation requests", async () => {
      mockGetCancellationRequests.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [{ id: "req-1", status: "PENDING" }] });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/inst-123/cancellation-requests").expect(200);
      expect(response.body.data).toHaveLength(1);
    });

    it("should approve cancellation request", async () => {
      mockApproveCancellation.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).patch("/api/v1/fahrschule/instructors/inst-123/cancellation-requests/req-1/approve").expect(200);
      expect(response.body.success).toBe(true);
    });

    it("should reject cancellation request", async () => {
      mockRejectCancellation.mockImplementation((req: any, res: any) => {
        res.json({ success: true });
      });

      const response = await request(app).patch("/api/v1/fahrschule/instructors/inst-123/cancellation-requests/req-1/reject").send({ reason: "Too late" }).expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Success Rate", () => {
    it("should get instructor success rate", async () => {
      mockGetSuccessRate.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: { pass_rate: 85, total_tests: 50 } });
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/inst-123/success-rate").expect(200);
      expect(response.body.data.pass_rate).toBe(85);
    });
  });

  describe("Appointments", () => {
    it("should get instructor appointments", async () => {
      mockGetAppointments.mockImplementation((req: any, res: any) => {
        res.json([{ id: "apt-1" }, { id: "apt-2" }]);
      });

      const response = await request(app).get("/api/v1/fahrschule/instructors/appointments/inst-123").expect(200);
      expect(response.body).toHaveLength(2);
    });
  });

  describe("Response Format", () => {
    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/fahrschule/instructors").expect(401);
      expect(response.body).toHaveProperty("success", false);
    });
  });
});
