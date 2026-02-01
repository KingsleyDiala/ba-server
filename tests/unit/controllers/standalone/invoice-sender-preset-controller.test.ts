/**
 * Invoice Sender Preset Controller Unit Tests
 *
 * Tests for invoice sender preset HTTP handlers:
 * - Get all sender presets for a business
 * - Get all sender options (presets + company settings)
 * - Get single sender preset by ID
 * - Create, update, delete sender presets
 * - Set default sender preset
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock sender preset service
const mockGetSenderPresetsService = jest.fn();
const mockGetSenderPresetService = jest.fn();
const mockCreateSenderPresetService = jest.fn();
const mockUpdateSenderPresetService = jest.fn();
const mockDeleteSenderPresetService = jest.fn();
const mockSetDefaultSenderPresetService = jest.fn();
const mockGetAllSenderOptionsService = jest.fn();

jest.unstable_mockModule("@/services/db/standalone/invoice-sender-preset-service.js", () => ({
  __esModule: true,
  getSenderPresetsService: mockGetSenderPresetsService,
  getSenderPresetService: mockGetSenderPresetService,
  createSenderPresetService: mockCreateSenderPresetService,
  updateSenderPresetService: mockUpdateSenderPresetService,
  deleteSenderPresetService: mockDeleteSenderPresetService,
  setDefaultSenderPresetService: mockSetDefaultSenderPresetService,
  getAllSenderOptionsService: mockGetAllSenderOptionsService,
}));

// Mock translation helper
jest.unstable_mockModule("@/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "de"),
}));

describe("Invoice Sender Preset Controller Tests", () => {
  let getSenderPresetsController: any;
  let getSenderOptionsController: any;
  let getSenderPresetController: any;
  let createSenderPresetController: any;
  let updateSenderPresetController: any;
  let deleteSenderPresetController: any;
  let setDefaultSenderPresetController: any;

  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeAll(async () => {
    const controller = await import(
      "../../../../src/controllers/standalone/invoice-sender-preset-controller.js"
    );
    getSenderPresetsController = controller.getSenderPresetsController;
    getSenderOptionsController = controller.getSenderOptionsController;
    getSenderPresetController = controller.getSenderPresetController;
    createSenderPresetController = controller.createSenderPresetController;
    updateSenderPresetController = controller.updateSenderPresetController;
    deleteSenderPresetController = controller.deleteSenderPresetController;
    setDefaultSenderPresetController = controller.setDefaultSenderPresetController;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getSenderPresetsController", () => {
    const mockPresets = [
      {
        id: "preset-1",
        business_id: "business-123",
        name: "Main Office",
        sender_name: "Test Company GmbH",
        phone: "+49 123 456789",
        address: "Main Street 1, Berlin",
        is_default: true,
      },
      {
        id: "preset-2",
        business_id: "business-123",
        name: "Branch Office",
        sender_name: "Test Company GmbH - Branch",
        phone: "+49 987 654321",
        address: "Branch Street 5, Munich",
        is_default: false,
      },
    ];

    it("should get all sender presets for a business", async () => {
      mockReq.query = { business_id: "business-123" };
      mockGetSenderPresetsService.mockResolvedValue(mockPresets);

      await getSenderPresetsController(mockReq, mockRes, mockNext);

      expect(mockGetSenderPresetsService).toHaveBeenCalledWith(
        { business_id: "business-123" },
        "de"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockPresets,
      });
    });

    it("should return 400 when business_id is missing", async () => {
      mockReq.query = {};

      await getSenderPresetsController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
      expect(mockGetSenderPresetsService).not.toHaveBeenCalled();
    });

    it("should forward service errors to next middleware", async () => {
      mockReq.query = { business_id: "business-123" };
      const error = new Error("Service error");
      mockGetSenderPresetsService.mockRejectedValue(error);

      await getSenderPresetsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getSenderOptionsController", () => {
    const mockOptions = [
      {
        id: "company",
        type: "company",
        name: "Company Settings",
        sender_name: "Default Company",
      },
      {
        id: "preset-1",
        type: "preset",
        name: "Custom Preset",
        sender_name: "Custom Sender",
      },
    ];

    it("should get all sender options for dropdown", async () => {
      mockReq.query = { business_id: "business-123" };
      mockGetAllSenderOptionsService.mockResolvedValue(mockOptions);

      await getSenderOptionsController(mockReq, mockRes, mockNext);

      expect(mockGetAllSenderOptionsService).toHaveBeenCalledWith("business-123", "de");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockOptions,
      });
    });

    it("should return 400 when business_id is missing", async () => {
      mockReq.query = {};

      await getSenderOptionsController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });
  });

  describe("getSenderPresetController", () => {
    const mockPreset = {
      id: "preset-123",
      business_id: "business-123",
      name: "Main Office",
      sender_name: "Test Company GmbH",
      phone: "+49 123 456789",
      address: "Main Street 1, Berlin",
      is_default: true,
    };

    it("should get a single sender preset by ID", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.query = { business_id: "business-123" };
      mockGetSenderPresetService.mockResolvedValue(mockPreset);

      await getSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockGetSenderPresetService).toHaveBeenCalledWith(
        "preset-123",
        "business-123",
        "de"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockPreset,
      });
    });

    it("should return 400 when business_id is missing", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.query = {};

      await getSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });
  });

  describe("createSenderPresetController", () => {
    const mockCreatedPreset = {
      id: "preset-new",
      business_id: "business-123",
      name: "New Office",
      sender_name: "New Company GmbH",
      phone: "+49 111 222333",
      address: "New Street 10, Hamburg",
      is_default: false,
    };

    it("should create a new sender preset", async () => {
      mockReq.body = {
        business_id: "business-123",
        name: "New Office",
        sender_name: "New Company GmbH",
        phone: "+49 111 222333",
        address: "New Street 10, Hamburg",
      };
      mockCreateSenderPresetService.mockResolvedValue(mockCreatedPreset);

      await createSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockCreateSenderPresetService).toHaveBeenCalledWith(mockReq.body, "de");
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCreatedPreset,
      });
    });

    it("should forward service errors to next middleware", async () => {
      mockReq.body = { business_id: "business-123", name: "Test" };
      const error = new Error("Validation failed");
      mockCreateSenderPresetService.mockRejectedValue(error);

      await createSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateSenderPresetController", () => {
    const mockUpdatedPreset = {
      id: "preset-123",
      business_id: "business-123",
      name: "Updated Office",
      sender_name: "Updated Company GmbH",
      phone: "+49 999 888777",
      address: "Updated Street 20, Berlin",
      is_default: true,
    };

    it("should update a sender preset", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.body = {
        business_id: "business-123",
        name: "Updated Office",
        sender_name: "Updated Company GmbH",
        phone: "+49 999 888777",
        address: "Updated Street 20, Berlin",
      };
      mockUpdateSenderPresetService.mockResolvedValue(mockUpdatedPreset);

      await updateSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockUpdateSenderPresetService).toHaveBeenCalledWith(
        "preset-123",
        "business-123",
        {
          name: "Updated Office",
          sender_name: "Updated Company GmbH",
          phone: "+49 999 888777",
          address: "Updated Street 20, Berlin",
        },
        "de"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockUpdatedPreset,
      });
    });

    it("should return 400 when business_id is missing", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.body = { name: "Updated Office" };

      await updateSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });
  });

  describe("deleteSenderPresetController", () => {
    it("should delete a sender preset", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.query = { business_id: "business-123" };
      mockDeleteSenderPresetService.mockResolvedValue(undefined);

      await deleteSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockDeleteSenderPresetService).toHaveBeenCalledWith(
        "preset-123",
        "business-123",
        "de"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
      });
    });

    it("should return 400 when business_id is missing", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.query = {};

      await deleteSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });
  });

  describe("setDefaultSenderPresetController", () => {
    const mockDefaultPreset = {
      id: "preset-123",
      business_id: "business-123",
      name: "Main Office",
      is_default: true,
    };

    it("should set a preset as default", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.body = { business_id: "business-123" };
      mockSetDefaultSenderPresetService.mockResolvedValue(mockDefaultPreset);

      await setDefaultSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockSetDefaultSenderPresetService).toHaveBeenCalledWith(
        "preset-123",
        "business-123",
        "de"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockDefaultPreset,
      });
    });

    it("should return 400 when business_id is missing", async () => {
      mockReq.params = { id: "preset-123" };
      mockReq.body = {};

      await setDefaultSenderPresetController(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "business_id is required",
      });
    });
  });
});
