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

// Mock the license rules service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/licenseRulesService.js", () => ({
  __esModule: true,
  getLicensePrerequisites: jest.fn() as jest.Mock<any>,
  getLicensePrerequisiteById: jest.fn() as jest.Mock<any>,
  getPrerequisitesForClass: jest.fn() as jest.Mock<any>,
  createLicensePrerequisite: jest.fn() as jest.Mock<any>,
  updateLicensePrerequisite: jest.fn() as jest.Mock<any>,
  deleteLicensePrerequisite: jest.fn() as jest.Mock<any>,
  getLicenseCreditRules: jest.fn() as jest.Mock<any>,
  getLicenseCreditRuleById: jest.fn() as jest.Mock<any>,
  getCreditRulesForTransition: jest.fn() as jest.Mock<any>,
  createLicenseCreditRule: jest.fn() as jest.Mock<any>,
  updateLicenseCreditRule: jest.fn() as jest.Mock<any>,
  deleteLicenseCreditRule: jest.fn() as jest.Mock<any>,
  importDefaultGermanRules: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    account: { id: "admin-1" },
    headers: {},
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
// Prerequisites Controller Tests
// ============================================================================

describe("Prerequisites Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/licenseRulesService.js");
    controller = await import("../../../../src/controllers/fahrschule/licenseRulesController.js");
  });

  describe("getPrerequisites", () => {
    it("should return 200 with all prerequisites", async () => {
      const { req, res } = createMockReqRes();

      const mockPrereqs = [
        { id: "prereq-1", target_class: { name: "B" }, min_age: 18 },
        { id: "prereq-2", target_class: { name: "C" }, min_age: 21 },
      ];
      (service.getLicensePrerequisites as jest.Mock<any>).mockResolvedValue(mockPrereqs);

      await controller.getPrerequisites(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockPrereqs })
      );
    });
  });

  describe("getPrerequisiteById", () => {
    it("should return 200 when prerequisite found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "prereq-1" };

      const mockPrereq = { id: "prereq-1", min_age: 18 };
      (service.getLicensePrerequisiteById as jest.Mock<any>).mockResolvedValue(mockPrereq);

      await controller.getPrerequisiteById(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockPrereq })
      );
    });

    it("should return 404 when prerequisite not found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "non-existent" };

      (service.getLicensePrerequisiteById as jest.Mock<any>).mockResolvedValue(null);

      await controller.getPrerequisiteById(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });
  });

  describe("getPrerequisitesForClass", () => {
    it("should return 200 with prerequisites for a class", async () => {
      const { req, res } = createMockReqRes();
      req.params = { classId: "class-C" };

      const mockPrereqs = [{ id: "prereq-1", required_class: { name: "B" } }];
      (service.getPrerequisitesForClass as jest.Mock<any>).mockResolvedValue(mockPrereqs);

      await controller.getPrerequisitesForClass(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockPrereqs })
      );
    });
  });

  describe("createPrerequisite", () => {
    it("should return 201 on success", async () => {
      const { req, res } = createMockReqRes();
      req.body = {
        target_class_id: "class-B",
        min_age: 18,
        exam_min_age: 18,
        allows_bf17: true,
      };

      const mockPrereq = { id: "new-prereq", min_age: 18 };
      (service.createLicensePrerequisite as jest.Mock<any>).mockResolvedValue(mockPrereq);

      await controller.createPrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockPrereq })
      );
    });

    it("should return 400 when target_class_id is missing", async () => {
      const { req, res } = createMockReqRes();
      req.body = { min_age: 18, exam_min_age: 18 };

      await controller.createPrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });

    it("should return 400 when min_age is missing", async () => {
      const { req, res } = createMockReqRes();
      req.body = { target_class_id: "class-B", exam_min_age: 18 };

      await controller.createPrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 when prerequisite already exists", async () => {
      const { req, res } = createMockReqRes();
      req.body = {
        target_class_id: "class-B",
        min_age: 18,
        exam_min_age: 18,
      };

      (service.createLicensePrerequisite as jest.Mock<any>).mockRejectedValue(
        new Error("Prerequisite already exists")
      );

      await controller.createPrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  describe("updatePrerequisite", () => {
    it("should return 200 on success", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "prereq-1" };
      req.body = { min_age: 17, allows_bf17: true };

      const mockPrereq = { id: "prereq-1", min_age: 17, allows_bf17: true };
      (service.updateLicensePrerequisite as jest.Mock<any>).mockResolvedValue(mockPrereq);

      await controller.updatePrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockPrereq })
      );
    });

    it("should return 404 when prerequisite not found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { min_age: 17 };

      (service.updateLicensePrerequisite as jest.Mock<any>).mockRejectedValue(
        new Error("Prerequisite not found")
      );

      await controller.updatePrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("deletePrerequisite", () => {
    it("should return 200 on success", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "prereq-1" };

      (service.deleteLicensePrerequisite as jest.Mock<any>).mockResolvedValue({});

      await controller.deletePrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    it("should return 404 when prerequisite not found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "non-existent" };

      (service.deleteLicensePrerequisite as jest.Mock<any>).mockRejectedValue(
        new Error("Prerequisite not found")
      );

      await controller.deletePrerequisite(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });
});

// ============================================================================
// Credit Rules Controller Tests
// ============================================================================

describe("Credit Rules Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/licenseRulesService.js");
    controller = await import("../../../../src/controllers/fahrschule/licenseRulesController.js");
  });

  describe("getCreditRules", () => {
    it("should return 200 with all credit rules", async () => {
      const { req, res } = createMockReqRes();

      const mockRules = [
        { id: "rule-1", source_class: { name: "A1" }, target_class: { name: "A2" } },
      ];
      (service.getLicenseCreditRules as jest.Mock<any>).mockResolvedValue(mockRules);

      await controller.getCreditRules(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockRules })
      );
    });
  });

  describe("getCreditRuleById", () => {
    it("should return 200 when rule found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "rule-1" };

      const mockRule = { id: "rule-1", credit_type: "WAIVE" };
      (service.getLicenseCreditRuleById as jest.Mock<any>).mockResolvedValue(mockRule);

      await controller.getCreditRuleById(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockRule })
      );
    });

    it("should return 404 when rule not found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "non-existent" };

      (service.getLicenseCreditRuleById as jest.Mock<any>).mockResolvedValue(null);

      await controller.getCreditRuleById(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("getCreditRulesForTransition", () => {
    it("should return 200 with rules for transition", async () => {
      const { req, res } = createMockReqRes();
      req.params = { sourceClassId: "class-A1", targetClassId: "class-A2" };

      const mockRules = [{ id: "rule-1", training_type: "PRACTICAL", credit_type: "WAIVE" }];
      (service.getCreditRulesForTransition as jest.Mock<any>).mockResolvedValue(mockRules);

      await controller.getCreditRulesForTransition(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockRules })
      );
      expect(service.getCreditRulesForTransition).toHaveBeenCalledWith("class-A1", "class-A2");
    });
  });

  describe("createCreditRule", () => {
    it("should return 201 on success", async () => {
      const { req, res } = createMockReqRes();
      req.body = {
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: "PRACTICAL",
        credit_type: "WAIVE",
        credit_value: 0,
      };

      const mockRule = { id: "new-rule", credit_type: "WAIVE" };
      (service.createLicenseCreditRule as jest.Mock<any>).mockResolvedValue(mockRule);

      await controller.createCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockRule })
      );
    });

    it("should return 400 when required fields are missing", async () => {
      const { req, res } = createMockReqRes();
      req.body = { source_class_id: "class-A1" };

      await controller.createCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should return 409 when rule already exists", async () => {
      const { req, res } = createMockReqRes();
      req.body = {
        source_class_id: "class-A1",
        target_class_id: "class-A2",
        training_type: "PRACTICAL",
        credit_type: "WAIVE",
        credit_value: 0,
      };

      (service.createLicenseCreditRule as jest.Mock<any>).mockRejectedValue(
        new Error("Credit rule already exists")
      );

      await controller.createCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
    });
  });

  describe("updateCreditRule", () => {
    it("should return 200 on success", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "rule-1" };
      req.body = { credit_value: 2 };

      const mockRule = { id: "rule-1", credit_value: 2 };
      (service.updateLicenseCreditRule as jest.Mock<any>).mockResolvedValue(mockRule);

      await controller.updateCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockRule })
      );
    });

    it("should return 404 when rule not found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { credit_value: 2 };

      (service.updateLicenseCreditRule as jest.Mock<any>).mockRejectedValue(
        new Error("Credit rule not found")
      );

      await controller.updateCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("deleteCreditRule", () => {
    it("should return 200 on success", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "rule-1" };

      (service.deleteLicenseCreditRule as jest.Mock<any>).mockResolvedValue({});

      await controller.deleteCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    it("should return 404 when rule not found", async () => {
      const { req, res } = createMockReqRes();
      req.params = { id: "non-existent" };

      (service.deleteLicenseCreditRule as jest.Mock<any>).mockRejectedValue(
        new Error("Credit rule not found")
      );

      await controller.deleteCreditRule(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });
});

// ============================================================================
// Import Defaults Controller Tests
// ============================================================================

describe("Import Defaults Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/fahrschule/licenseRulesService.js");
    controller = await import("../../../../src/controllers/fahrschule/licenseRulesController.js");
  });

  describe("importDefaults", () => {
    it("should return 200 with import results", async () => {
      const { req, res } = createMockReqRes();

      const mockResults = {
        prerequisitesCreated: 10,
        creditRulesCreated: 4,
        errors: [],
      };
      (service.importDefaultGermanRules as jest.Mock<any>).mockResolvedValue(mockResults);

      await controller.importDefaults(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockResults })
      );
    });

    it("should return 200 with errors when some imports fail", async () => {
      const { req, res } = createMockReqRes();

      const mockResults = {
        prerequisitesCreated: 5,
        creditRulesCreated: 2,
        errors: ["Class not found: CE", "Class not found: D"],
      };
      (service.importDefaultGermanRules as jest.Mock<any>).mockResolvedValue(mockResults);

      await controller.importDefaults(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: mockResults })
      );
    });
  });
});
