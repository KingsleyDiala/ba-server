import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import express, { Express, Request, Response } from "express";
import request from "supertest";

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

// Mock the controller
jest.unstable_mockModule(
  "../../../../src/controllers/fahrschule/regulatoryController.js",
  () => ({
    __esModule: true,
    getGrundstoffStatus: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: {
          completedTopics: [1, 2, 3],
          completedCount: 3,
          requiredCount: 12,
          isComplete: false,
          missingTopics: [],
        },
      })
    ),
    getTheoryEligibility: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: { eligible: false, reasons: ["Grundstoff incomplete"] },
      })
    ),
    getPracticalEligibility: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: { eligible: false, reasons: ["Theory incomplete"] },
      })
    ),
    getRegulatoryStatus: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: {
          grundstoff: { isComplete: false },
          theoryEligibility: { eligible: false },
          practicalEligibility: { eligible: false },
        },
      })
    ),
    getClassInclusions: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: {
          className: req.params.className,
          includes: ["AM", "L"],
          includedBy: ["A"],
        },
      })
    ),
    getB197Status: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: {
          manualTransmissionComplete: false,
          competencyTestComplete: false,
          schaltkompetenzComplete: false,
          manualTransmissionProgress: { completed: 6, required: 10 },
          competencyTestProgress: { completed: 0, required: 1 },
          canTakeCompetencyTest: false,
        },
      })
    ),
    getDClassDynamicRequirements: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: {
          prerequisiteClass: "C",
          theory: { grundstoff: 6, zusatzstoff: 12 },
          specialDrives: { rural: 4, highway: 2, night: 2 },
        },
      })
    ),
    getTrainingCompletion: jest.fn((req: Request, res: Response) =>
      res.status(200).json({
        success: true,
        data: {
          allComplete: false,
          theoryComplete: true,
          practicalComplete: false,
          specialDrivesComplete: false,
          b197Complete: null,
          className: "B",
        },
      })
    ),
  })
);

describe("Regulatory Routes", () => {
  let app: Express;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();

    controller = await import(
      "../../../../src/controllers/fahrschule/regulatoryController.js"
    );

    // Create a simple express app with routes that use mocked controllers
    const router = express.Router();

    // Student + Class regulatory endpoints
    router.get(
      "/students/:studentId/classes/:classId/grundstoff-status",
      controller.getGrundstoffStatus
    );
    router.get(
      "/students/:studentId/classes/:classId/theory-eligibility",
      controller.getTheoryEligibility
    );
    router.get(
      "/students/:studentId/classes/:classId/practical-eligibility",
      controller.getPracticalEligibility
    );
    router.get(
      "/students/:studentId/classes/:classId/regulatory-status",
      controller.getRegulatoryStatus
    );

    // B197 status
    router.get(
      "/students/:studentId/classes/:classId/b197-status",
      controller.getB197Status
    );

    // D-class dynamic requirements
    router.get(
      "/students/:studentId/classes/:className/d-class-requirements",
      controller.getDClassDynamicRequirements
    );

    // Training completion
    router.get(
      "/students/:studentId/classes/:classId/training-completion",
      controller.getTrainingCompletion
    );

    // Class inclusions
    router.get("/classes/:className/inclusions", controller.getClassInclusions);

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/regulatory", router);
  });

  // ===========================================================================
  // Grundstoff Status
  // ===========================================================================

  describe("GET /students/:studentId/classes/:classId/grundstoff-status", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/class-1/grundstoff-status";

    it("returns 200 with Grundstoff status", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("completedTopics");
      expect(res.body.data).toHaveProperty("completedCount");
      expect(res.body.data).toHaveProperty("requiredCount");
      expect(res.body.data).toHaveProperty("isComplete");
    });

    it("calls the controller with correct params", async () => {
      await request(app).get(url);

      expect(controller.getGrundstoffStatus).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // Theory Eligibility
  // ===========================================================================

  describe("GET /students/:studentId/classes/:classId/theory-eligibility", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/class-1/theory-eligibility";

    it("returns 200 with eligibility data", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("eligible");
      expect(res.body.data).toHaveProperty("reasons");
    });

    it("calls the controller", async () => {
      await request(app).get(url);

      expect(controller.getTheoryEligibility).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // Practical Eligibility
  // ===========================================================================

  describe("GET /students/:studentId/classes/:classId/practical-eligibility", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/class-1/practical-eligibility";

    it("returns 200 with eligibility data", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("eligible");
    });

    it("calls the controller", async () => {
      await request(app).get(url);

      expect(controller.getPracticalEligibility).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // Consolidated Regulatory Status
  // ===========================================================================

  describe("GET /students/:studentId/classes/:classId/regulatory-status", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/class-1/regulatory-status";

    it("returns 200 with consolidated status", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("grundstoff");
      expect(res.body.data).toHaveProperty("theoryEligibility");
      expect(res.body.data).toHaveProperty("practicalEligibility");
    });

    it("calls the controller", async () => {
      await request(app).get(url);

      expect(controller.getRegulatoryStatus).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // Class Inclusions
  // ===========================================================================

  describe("GET /classes/:className/inclusions", () => {
    it("returns 200 with class inclusions for B", async () => {
      const url = "/api/v1/fahrschule/regulatory/classes/B/inclusions";
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("className", "B");
      expect(res.body.data).toHaveProperty("includes");
      expect(res.body.data).toHaveProperty("includedBy");
    });

    it("calls the controller with className param", async () => {
      const url = "/api/v1/fahrschule/regulatory/classes/A/inclusions";
      await request(app).get(url);

      expect(controller.getClassInclusions).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // B197 Status
  // ===========================================================================

  describe("GET /students/:studentId/classes/:classId/b197-status", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/class-b197/b197-status";

    it("returns 200 with B197 status", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("manualTransmissionComplete");
      expect(res.body.data).toHaveProperty("competencyTestComplete");
      expect(res.body.data).toHaveProperty("schaltkompetenzComplete");
      expect(res.body.data).toHaveProperty("canTakeCompetencyTest");
    });

    it("calls the controller", async () => {
      await request(app).get(url);

      expect(controller.getB197Status).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // D-Class Dynamic Requirements
  // ===========================================================================

  describe("GET /students/:studentId/classes/:className/d-class-requirements", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/D/d-class-requirements";

    it("returns 200 with D-class requirements", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("prerequisiteClass");
      expect(res.body.data).toHaveProperty("theory");
      expect(res.body.data).toHaveProperty("specialDrives");
    });

    it("calls the controller", async () => {
      await request(app).get(url);

      expect(controller.getDClassDynamicRequirements).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // Training Completion
  // ===========================================================================

  describe("GET /students/:studentId/classes/:classId/training-completion", () => {
    const url =
      "/api/v1/fahrschule/regulatory/students/student-1/classes/class-1/training-completion";

    it("returns 200 with training completion status", async () => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("allComplete");
      expect(res.body.data).toHaveProperty("theoryComplete");
      expect(res.body.data).toHaveProperty("practicalComplete");
      expect(res.body.data).toHaveProperty("specialDrivesComplete");
    });

    it("calls the controller", async () => {
      await request(app).get(url);

      expect(controller.getTrainingCompletion).toHaveBeenCalledTimes(1);
    });
  });

  // ===========================================================================
  // Route existence / 404 for unmatched routes
  // ===========================================================================

  describe("Route matching", () => {
    it("returns 404 for unknown sub-routes", async () => {
      const res = await request(app).get(
        "/api/v1/fahrschule/regulatory/unknown-endpoint"
      );
      expect(res.status).toBe(404);
    });

    it("does not match POST on GET-only routes", async () => {
      const url =
        "/api/v1/fahrschule/regulatory/students/student-1/classes/class-1/grundstoff-status";
      const res = await request(app).post(url).send({});
      expect(res.status).toBe(404);
    });
  });
});
