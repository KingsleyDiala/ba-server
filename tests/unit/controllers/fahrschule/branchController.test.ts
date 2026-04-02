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

// Mock the branch service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/branches.js", () => ({
  __esModule: true,
  getAllBranches: jest.fn() as jest.Mock<any>,
  getBranch: jest.fn() as jest.Mock<any>,
  createBranch: jest.fn() as jest.Mock<any>,
  updateBranch: jest.fn() as jest.Mock<any>,
  deleteBranch: jest.fn() as jest.Mock<any>,
  checkBranchDependencies: jest.fn() as jest.Mock<any>,
}));

// Mock geocode utility
jest.unstable_mockModule("../../../../src/utils/geocode.js", () => ({
  __esModule: true,
  geocodeAddress: jest.fn() as jest.Mock<any>,
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      recordsDeleted: () => "Datensätze gelöscht",
      dataDeleted: () => "Daten gelöscht",
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
    query: overrides.query || {},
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
// Branch Controller Tests
// ============================================================================

describe("Branch Controller", () => {
  let branchService: any;
  let controller: any;

  const mockBranch = {
    id: "branch-1",
    name: "Hauptfiliale Berlin",
    address: "Hauptstraße 1",
    city: "Berlin",
    postal_code: "10115",
    phone: "+49123456789",
    email: "berlin@fahrschule.de",
    is_main: true,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockBranch2 = {
    id: "branch-2",
    name: "Filiale München",
    address: "Nebenstraße 2",
    city: "München",
    postal_code: "80331",
    phone: "+49987654321",
    email: "muenchen@fahrschule.de",
    is_main: false,
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    branchService = await import("../../../../src/services/db/fahrschule/branches.js");
    controller = await import("../../../../src/controllers/fahrschule/branchController.js");
  });

  // ==========================================================================
  // GET /branches
  // ==========================================================================

  describe("getBranches", () => {
    it("should return all branches with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockBranches = [mockBranch, mockBranch2];

      (branchService.getAllBranches as jest.Mock).mockResolvedValue(mockBranches);

      await controller.getBranches(req, res, next);

      expect(branchService.getAllBranches).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockBranches);
      expect(next).not.toHaveBeenCalled();
    });

    it("should return empty array when no branches exist", async () => {
      const { req, res, next } = createMockReqRes();

      (branchService.getAllBranches as jest.Mock).mockResolvedValue([]);

      await controller.getBranches(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (branchService.getAllBranches as jest.Mock).mockRejectedValue(error);

      await controller.getBranches(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /branches/branch (uses query param for id)
  // ==========================================================================

  describe("getBranch", () => {
    it("should return single branch with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        query: { id: "branch-1" },
      });

      (branchService.getBranch as jest.Mock).mockResolvedValue(mockBranch);

      await controller.getBranch(req, res, next);

      expect(branchService.getBranch).toHaveBeenCalledWith("branch-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockBranch);
    });

    it("should call next with error when branch not found", async () => {
      const { req, res, next } = createMockReqRes({
        query: { id: "non-existent" },
      });
      const error = new Error("Branch not found");

      (branchService.getBranch as jest.Mock).mockRejectedValue(error);

      await controller.getBranch(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should call service with undefined when id not provided", async () => {
      const { req, res, next } = createMockReqRes({
        query: {},
      });

      (branchService.getBranch as jest.Mock).mockResolvedValue(null);

      await controller.getBranch(req, res, next);

      expect(branchService.getBranch).toHaveBeenCalledWith(undefined);
    });
  });

  // ==========================================================================
  // POST /branches
  // ==========================================================================

  describe("registerBranch", () => {
    it("should create branch and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "Hauptfiliale Berlin",
          address: "Hauptstraße 1",
          city: "Berlin",
          postal_code: "10115",
          phone: "+49123456789",
          email: "berlin@fahrschule.de",
          is_main: true,
        },
      });

      (branchService.createBranch as jest.Mock).mockResolvedValue(mockBranch);

      await controller.registerBranch(req, res, next);

      expect(branchService.createBranch).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(mockBranch);
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          name: "New Branch",
        },
      });
      const error = new Error("Validation error");

      (branchService.createBranch as jest.Mock).mockRejectedValue(error);

      await controller.registerBranch(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /branches/:id
  // ==========================================================================

  describe("updateBranch", () => {
    it("should update branch and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "branch-1" },
        body: { name: "Updated Branch Name" },
      });
      const updatedBranch = { ...mockBranch, name: "Updated Branch Name" };

      (branchService.updateBranch as jest.Mock).mockResolvedValue(updatedBranch);

      await controller.updateBranch(req, res, next);

      expect(branchService.updateBranch).toHaveBeenCalledWith("branch-1", {
        name: "Updated Branch Name",
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(updatedBranch);
    });

    it("should update branch with multiple fields", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "branch-1" },
        body: {
          name: "Updated Branch",
          city: "Hamburg",
          postal_code: "20095",
        },
      });
      const updatedBranch = {
        ...mockBranch,
        name: "Updated Branch",
        city: "Hamburg",
        postal_code: "20095",
      };

      (branchService.updateBranch as jest.Mock).mockResolvedValue(updatedBranch);

      await controller.updateBranch(req, res, next);

      expect(branchService.updateBranch).toHaveBeenCalledWith("branch-1", {
        name: "Updated Branch",
        city: "Hamburg",
        postal_code: "20095",
      });
    });

    it("should call next with error when branch not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { name: "Updated" },
      });
      const error = new Error("Branch not found");

      (branchService.updateBranch as jest.Mock).mockRejectedValue(error);

      await controller.updateBranch(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /branches
  // ==========================================================================

  describe("deleteBranch", () => {
    it("should delete a branch and return success message", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "branch-1" },
      });

      (branchService.deleteBranch as jest.Mock).mockResolvedValue(undefined);

      await controller.deleteBranch(req, res, next);

      expect(branchService.deleteBranch).toHaveBeenCalledWith("branch-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: "Daten gelöscht",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "branch-1" },
      });
      const error = new Error("Database error");

      (branchService.deleteBranch as jest.Mock).mockRejectedValue(error);

      await controller.deleteBranch(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /branches/:id/dependencies
  // ==========================================================================

  describe("getBranchDependencies", () => {
    it("should return branch dependencies with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "branch-1" },
      });
      const mockDependencies = {
        instructors: 2,
        students: 5,
        vehicles: 1,
        canDelete: false,
      };

      (branchService.checkBranchDependencies as jest.Mock).mockResolvedValue(mockDependencies);

      await controller.getBranchDependencies(req, res, next);

      expect(branchService.checkBranchDependencies).toHaveBeenCalledWith("branch-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ data: mockDependencies });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Branch not found");

      (branchService.checkBranchDependencies as jest.Mock).mockRejectedValue(error);

      await controller.getBranchDependencies(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
