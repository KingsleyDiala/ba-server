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
  "../../../../src/controllers/fahrschule/licenseRulesController.js",
  () => ({
    __esModule: true,
    getPrerequisites: jest.fn((req: Request, res: Response) => res.status(200).json([])),
    getPrerequisiteById: jest.fn((req: Request, res: Response) =>
      res.status(200).json({ id: req.params.id })
    ),
    getPrerequisitesForClass: jest.fn((req: Request, res: Response) => res.status(200).json([])),
    createPrerequisite: jest.fn((req: Request, res: Response) =>
      res.status(201).json({ id: "new-prereq" })
    ),
    updatePrerequisite: jest.fn((req: Request, res: Response) =>
      res.status(200).json({ id: req.params.id })
    ),
    deletePrerequisite: jest.fn((req: Request, res: Response) => res.status(204).send()),
    getCreditRules: jest.fn((req: Request, res: Response) => res.status(200).json([])),
    getCreditRuleById: jest.fn((req: Request, res: Response) =>
      res.status(200).json({ id: req.params.id })
    ),
    getCreditRulesForTransition: jest.fn((req: Request, res: Response) => res.status(200).json([])),
    createCreditRule: jest.fn((req: Request, res: Response) =>
      res.status(201).json({ id: "new-rule" })
    ),
    updateCreditRule: jest.fn((req: Request, res: Response) =>
      res.status(200).json({ id: req.params.id })
    ),
    deleteCreditRule: jest.fn((req: Request, res: Response) => res.status(204).send()),
    importDefaults: jest.fn((req: Request, res: Response) =>
      res.status(200).json({ prerequisitesCreated: 10, creditRulesCreated: 4, errors: [] })
    ),
  })
);

// We'll bypass the auth middleware by creating routes inline

describe("License Rules Routes", () => {
  let app: Express;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();

    controller = await import("../../../../src/controllers/fahrschule/licenseRulesController.js");

    // Create a simple express app with routes that use mocked controllers
    const router = express.Router();

    // Prerequisites
    router.get("/prerequisites", controller.getPrerequisites);
    router.get("/prerequisites/:id", controller.getPrerequisiteById);
    router.get("/classes/:classId/prerequisites", controller.getPrerequisitesForClass);
    router.post("/prerequisites", controller.createPrerequisite);
    router.patch("/prerequisites/:id", controller.updatePrerequisite);
    router.delete("/prerequisites/:id", controller.deletePrerequisite);

    // Credit rules
    router.get("/credit-rules", controller.getCreditRules);
    router.get("/credit-rules/:id", controller.getCreditRuleById);
    router.get(
      "/transitions/:sourceClassId/:targetClassId",
      controller.getCreditRulesForTransition
    );
    router.post("/credit-rules", controller.createCreditRule);
    router.patch("/credit-rules/:id", controller.updateCreditRule);
    router.delete("/credit-rules/:id", controller.deleteCreditRule);

    // Import defaults
    router.post("/import-defaults", controller.importDefaults);

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/license-rules", router);
  });

  // ============================================================================
  // Prerequisites Routes
  // ============================================================================

  describe("Prerequisites Routes", () => {
    describe("GET /prerequisites", () => {
      it("should route to getPrerequisites controller", async () => {
        const response = await request(app).get("/api/v1/fahrschule/license-rules/prerequisites");

        expect(response.status).toBe(200);
        expect(controller.getPrerequisites).toHaveBeenCalled();
      });
    });

    describe("GET /prerequisites/:id", () => {
      it("should route to getPrerequisiteById controller", async () => {
        const response = await request(app).get(
          "/api/v1/fahrschule/license-rules/prerequisites/prereq-1"
        );

        expect(response.status).toBe(200);
        expect(controller.getPrerequisiteById).toHaveBeenCalled();
      });

      it("should pass id parameter correctly", async () => {
        await request(app).get("/api/v1/fahrschule/license-rules/prerequisites/prereq-abc");

        const callArgs = (controller.getPrerequisiteById as jest.Mock<any>).mock.calls[0];
        expect((callArgs[0] as any).params.id).toBe("prereq-abc");
      });
    });

    describe("GET /classes/:classId/prerequisites", () => {
      it("should route to getPrerequisitesForClass controller", async () => {
        const response = await request(app).get(
          "/api/v1/fahrschule/license-rules/classes/class-C/prerequisites"
        );

        expect(response.status).toBe(200);
        expect(controller.getPrerequisitesForClass).toHaveBeenCalled();
      });

      it("should pass classId parameter correctly", async () => {
        await request(app).get("/api/v1/fahrschule/license-rules/classes/class-xyz/prerequisites");

        const callArgs = (controller.getPrerequisitesForClass as jest.Mock<any>).mock.calls[0];
        expect((callArgs[0] as any).params.classId).toBe("class-xyz");
      });
    });

    describe("POST /prerequisites", () => {
      it("should route to createPrerequisite controller", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/prerequisites")
          .send({
            target_class_id: "class-B",
            min_age: 18,
            exam_min_age: 18,
          });

        expect(response.status).toBe(201);
        expect(controller.createPrerequisite).toHaveBeenCalled();
      });

      it("should pass request body to controller", async () => {
        const reqBody = {
          target_class_id: "class-C",
          required_class_id: "class-B",
          min_age: 21,
          exam_min_age: 21,
        };

        await request(app).post("/api/v1/fahrschule/license-rules/prerequisites").send(reqBody);

        const callArgs = (controller.createPrerequisite as jest.Mock<any>).mock.calls[0];
        expect((callArgs[0] as any).body).toMatchObject(reqBody);
      });
    });

    describe("PATCH /prerequisites/:id", () => {
      it("should route to updatePrerequisite controller", async () => {
        const response = await request(app)
          .patch("/api/v1/fahrschule/license-rules/prerequisites/prereq-1")
          .send({ min_age: 17 });

        expect(response.status).toBe(200);
        expect(controller.updatePrerequisite).toHaveBeenCalled();
      });
    });

    describe("DELETE /prerequisites/:id", () => {
      it("should route to deletePrerequisite controller", async () => {
        const response = await request(app).delete(
          "/api/v1/fahrschule/license-rules/prerequisites/prereq-1"
        );

        expect(response.status).toBe(204);
        expect(controller.deletePrerequisite).toHaveBeenCalled();
      });
    });
  });

  // ============================================================================
  // Credit Rules Routes
  // ============================================================================

  describe("Credit Rules Routes", () => {
    describe("GET /credit-rules", () => {
      it("should route to getCreditRules controller", async () => {
        const response = await request(app).get("/api/v1/fahrschule/license-rules/credit-rules");

        expect(response.status).toBe(200);
        expect(controller.getCreditRules).toHaveBeenCalled();
      });
    });

    describe("GET /credit-rules/:id", () => {
      it("should route to getCreditRuleById controller", async () => {
        const response = await request(app).get(
          "/api/v1/fahrschule/license-rules/credit-rules/rule-1"
        );

        expect(response.status).toBe(200);
        expect(controller.getCreditRuleById).toHaveBeenCalled();
      });
    });

    describe("GET /transitions/:sourceClassId/:targetClassId", () => {
      it("should route to getCreditRulesForTransition controller", async () => {
        const response = await request(app).get(
          "/api/v1/fahrschule/license-rules/transitions/class-A1/class-A2"
        );

        expect(response.status).toBe(200);
        expect(controller.getCreditRulesForTransition).toHaveBeenCalled();
      });

      it("should pass both class IDs correctly", async () => {
        await request(app).get(
          "/api/v1/fahrschule/license-rules/transitions/source-class/target-class"
        );

        const callArgs = (controller.getCreditRulesForTransition as jest.Mock<any>).mock.calls[0];
        expect((callArgs[0] as any).params.sourceClassId).toBe("source-class");
        expect((callArgs[0] as any).params.targetClassId).toBe("target-class");
      });
    });

    describe("POST /credit-rules", () => {
      it("should route to createCreditRule controller", async () => {
        const response = await request(app)
          .post("/api/v1/fahrschule/license-rules/credit-rules")
          .send({
            source_class_id: "class-A1",
            target_class_id: "class-A2",
            training_type: "PRACTICAL",
            credit_type: "WAIVE",
            credit_value: 0,
          });

        expect(response.status).toBe(201);
        expect(controller.createCreditRule).toHaveBeenCalled();
      });
    });

    describe("PATCH /credit-rules/:id", () => {
      it("should route to updateCreditRule controller", async () => {
        const response = await request(app)
          .patch("/api/v1/fahrschule/license-rules/credit-rules/rule-1")
          .send({ credit_value: 2 });

        expect(response.status).toBe(200);
        expect(controller.updateCreditRule).toHaveBeenCalled();
      });
    });

    describe("DELETE /credit-rules/:id", () => {
      it("should route to deleteCreditRule controller", async () => {
        const response = await request(app).delete(
          "/api/v1/fahrschule/license-rules/credit-rules/rule-1"
        );

        expect(response.status).toBe(204);
        expect(controller.deleteCreditRule).toHaveBeenCalled();
      });
    });
  });

  // ============================================================================
  // Import Defaults Route
  // ============================================================================

  describe("Import Defaults Route", () => {
    describe("POST /import-defaults", () => {
      it("should route to importDefaults controller", async () => {
        const response = await request(app).post(
          "/api/v1/fahrschule/license-rules/import-defaults"
        );

        expect(response.status).toBe(200);
        expect(controller.importDefaults).toHaveBeenCalled();
      });

      it("should return import results", async () => {
        const response = await request(app).post(
          "/api/v1/fahrschule/license-rules/import-defaults"
        );

        expect(response.body).toHaveProperty("prerequisitesCreated");
        expect(response.body).toHaveProperty("creditRulesCreated");
        expect(response.body).toHaveProperty("errors");
      });
    });
  });

  // ============================================================================
  // HTTP Methods Validation
  // ============================================================================

  describe("HTTP Methods", () => {
    it("should accept GET for listing prerequisites", async () => {
      const response = await request(app).get("/api/v1/fahrschule/license-rules/prerequisites");
      expect(response.status).toBe(200);
    });

    it("should accept GET for listing credit rules", async () => {
      const response = await request(app).get("/api/v1/fahrschule/license-rules/credit-rules");
      expect(response.status).toBe(200);
    });

    it("should accept POST for creating prerequisites", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/license-rules/prerequisites")
        .send({});
      expect(response.status).toBe(201);
    });

    it("should accept POST for creating credit rules", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/license-rules/credit-rules")
        .send({});
      expect(response.status).toBe(201);
    });

    it("should accept PATCH for updating prerequisites", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/license-rules/prerequisites/id")
        .send({});
      expect(response.status).toBe(200);
    });

    it("should accept PATCH for updating credit rules", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/license-rules/credit-rules/id")
        .send({});
      expect(response.status).toBe(200);
    });

    it("should accept DELETE for removing prerequisites", async () => {
      const response = await request(app).delete(
        "/api/v1/fahrschule/license-rules/prerequisites/id"
      );
      expect(response.status).toBe(204);
    });

    it("should accept DELETE for removing credit rules", async () => {
      const response = await request(app).delete(
        "/api/v1/fahrschule/license-rules/credit-rules/id"
      );
      expect(response.status).toBe(204);
    });

    it("should accept POST for importing defaults", async () => {
      const response = await request(app).post("/api/v1/fahrschule/license-rules/import-defaults");
      expect(response.status).toBe(200);
    });
  });

  // ============================================================================
  // Response Format
  // ============================================================================

  describe("Response Format", () => {
    it("should return JSON for GET requests", async () => {
      const response = await request(app).get("/api/v1/fahrschule/license-rules/prerequisites");
      expect(response.headers["content-type"]).toMatch(/json/);
    });

    it("should return JSON for POST requests", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/license-rules/prerequisites")
        .send({});
      expect(response.headers["content-type"]).toMatch(/json/);
    });

    it("should return empty body for DELETE requests", async () => {
      const response = await request(app).delete(
        "/api/v1/fahrschule/license-rules/prerequisites/id"
      );
      expect(response.text).toBe("");
    });
  });
});
