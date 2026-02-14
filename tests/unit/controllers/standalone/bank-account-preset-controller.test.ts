/**
 * Bank Account Preset Controller Unit Tests
 *
 * Tests the bank account preset controller functions for:
 * - CRUD operations
 * - Business validation
 * - Error handling
 */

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

// Mock the bank account preset service
jest.unstable_mockModule("../../../../src/services/db/standalone/bank-account-preset-service.js", () => ({
  __esModule: true,
  getBankAccountPresetsService: jest.fn() as jest.Mock<any>,
  getBankAccountPresetService: jest.fn() as jest.Mock<any>,
  createBankAccountPresetService: jest.fn() as jest.Mock<any>,
  updateBankAccountPresetService: jest.fn() as jest.Mock<any>,
  deleteBankAccountPresetService: jest.fn() as jest.Mock<any>,
  setDefaultBankAccountPresetService: jest.fn() as jest.Mock<any>,
  getAllBankAccountOptionsService: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    query: {},
    account: { id: "account-123" },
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

describe("Bank Account Preset Controller", () => {
  let service: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    service = await import("../../../../src/services/db/standalone/bank-account-preset-service.js");
    controller = await import("../../../../src/controllers/standalone/bank-account-preset-controller.js");
  });

  describe("getBankAccountPresetsController", () => {
    it("should return 200 with all presets for a business", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const mockPresets = [
        {
          id: "preset-1",
          name: "Business Account",
          bank_name: "Deutsche Bank",
          iban: "DE89370400440532013000",
          bic: "COBADEFFXXX",
          account_holder: "Test Company GmbH",
          is_default: true,
        },
        {
          id: "preset-2",
          name: "Savings Account",
          bank_name: "Commerzbank",
          iban: "DE91100000000123456789",
          bic: "DRESDEFFXXX",
          account_holder: "Test Company GmbH",
          is_default: false,
        },
      ];
      (service.getBankAccountPresetsService as jest.Mock<any>).mockResolvedValue(mockPresets);

      await controller.getBankAccountPresetsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockPresets,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      await controller.getBankAccountPresetsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should pass error to next middleware on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const error = new Error("Database error");
      (service.getBankAccountPresetsService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getBankAccountPresetsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getBankAccountPresetController", () => {
    it("should return 200 when preset is found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.query = { business_id: "business-123" };

      const mockPreset = {
        id: "preset-123",
        name: "Business Account",
        bank_name: "Deutsche Bank",
        iban: "DE89370400440532013000",
        is_default: true,
      };
      (service.getBankAccountPresetService as jest.Mock<any>).mockResolvedValue(mockPreset);

      await controller.getBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockPreset,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.query = {};

      await controller.getBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should pass error to next when preset not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.query = { business_id: "business-123" };

      const error = new Error("Preset not found");
      (service.getBankAccountPresetService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getBankAccountPresetController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getBankAccountOptionsController", () => {
    it("should return 200 with all bank account options", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const mockOptions = [
        {
          id: "company",
          type: "company",
          name: "Firmen-Bankverbindung",
          bank_name: "Deutsche Bank",
          iban: "DE89370400440532013000",
          is_default: true,
        },
        {
          id: "preset-1",
          type: "preset",
          name: "Alternate Account",
          bank_name: "Commerzbank",
          iban: "DE91100000000123456789",
          is_default: false,
        },
      ];
      (service.getAllBankAccountOptionsService as jest.Mock<any>).mockResolvedValue(mockOptions);

      await controller.getBankAccountOptionsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockOptions,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      await controller.getBankAccountOptionsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  describe("createBankAccountPresetController", () => {
    it("should return 201 on successful creation", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        business_id: "business-123",
        name: "New Account",
        bank_name: "Sparkasse",
        iban: "DE12500105170648489890",
        bic: "INGDDEFFXXX",
        account_holder: "Test Company GmbH",
        is_default: false,
      };

      const mockCreated = { id: "preset-new", ...req.body };
      (service.createBankAccountPresetService as jest.Mock<any>).mockResolvedValue(mockCreated);

      await controller.createBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockCreated,
        })
      );
    });

    it("should pass error to next on validation failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        business_id: "business-123",
        name: "Test",
      };

      const error = new Error("Validation error");
      (service.createBankAccountPresetService as jest.Mock<any>).mockRejectedValue(error);

      await controller.createBankAccountPresetController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    it("should pass conflict error on duplicate name", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        business_id: "business-123",
        name: "Existing Name",
        bank_name: "Test Bank",
        iban: "DE89370400440532013000",
        account_holder: "Test",
      };

      const error = new Error("Bank account preset with this name already exists");
      (service.createBankAccountPresetService as jest.Mock<any>).mockRejectedValue(error);

      await controller.createBankAccountPresetController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("updateBankAccountPresetController", () => {
    it("should return 200 on successful update", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.body = {
        business_id: "business-123",
        name: "Updated Name",
        bank_name: "Updated Bank",
      };

      const mockUpdated = { id: "preset-123", ...req.body };
      (service.updateBankAccountPresetService as jest.Mock<any>).mockResolvedValue(mockUpdated);

      await controller.updateBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockUpdated,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.body = { name: "Updated" };

      await controller.updateBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next when preset not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { business_id: "business-123", name: "Updated" };

      const error = new Error("Preset not found");
      (service.updateBankAccountPresetService as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateBankAccountPresetController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("deleteBankAccountPresetController", () => {
    it("should return 200 on successful deletion", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.query = { business_id: "business-123" };

      (service.deleteBankAccountPresetService as jest.Mock<any>).mockResolvedValue(undefined);

      await controller.deleteBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.query = {};

      await controller.deleteBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next when preset not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.query = { business_id: "business-123" };

      const error = new Error("Preset not found");
      (service.deleteBankAccountPresetService as jest.Mock<any>).mockRejectedValue(error);

      await controller.deleteBankAccountPresetController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("setDefaultBankAccountPresetController", () => {
    it("should return 200 on successful default set", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.body = { business_id: "business-123" };

      const mockPreset = {
        id: "preset-123",
        name: "Business Account",
        is_default: true,
      };
      (service.setDefaultBankAccountPresetService as jest.Mock<any>).mockResolvedValue(mockPreset);

      await controller.setDefaultBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockPreset,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "preset-123" };
      req.body = {};

      await controller.setDefaultBankAccountPresetController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next when preset not found", async () => {
      const { req, res, next } = createMockReqRes();
      req.params = { id: "non-existent" };
      req.body = { business_id: "business-123" };

      const error = new Error("Preset not found");
      (service.setDefaultBankAccountPresetService as jest.Mock<any>).mockRejectedValue(error);

      await controller.setDefaultBankAccountPresetController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
