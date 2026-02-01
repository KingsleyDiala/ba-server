/**
 * Branding Controller Unit Tests
 *
 * Tests the branding controller functions for:
 * - Branding CRUD operations
 * - Logo upload/removal
 * - Payment settings management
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

// Mock the branding service
jest.unstable_mockModule("../../../../src/services/db/standalone/brandingService.js", () => ({
  __esModule: true,
  getBrandingService: jest.fn() as jest.Mock<any>,
  upsertBrandingService: jest.fn() as jest.Mock<any>,
  updateLogoService: jest.fn() as jest.Mock<any>,
  removeLogoService: jest.fn() as jest.Mock<any>,
  getPaymentSettingsService: jest.fn() as jest.Mock<any>,
  updatePaymentSettingsService: jest.fn() as jest.Mock<any>,
}));

// Mock the file upload service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn() as jest.Mock<any>,
}));

// Helper to create mock request/response
function createMockReqRes() {
  const req = {
    params: {},
    body: {},
    query: {},
    account: { id: "account-123" },
    headers: {},
    files: null,
  } as unknown as Request;

  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  } as unknown as Response;

  const next = jest.fn() as NextFunction;

  return { req, res, next };
}

describe("Branding Controller", () => {
  let brandingService: any;
  let filesService: any;
  let controller: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    brandingService = await import("../../../../src/services/db/standalone/brandingService.js");
    filesService = await import("../../../../src/services/db/fahrschule/files-service.js");
    controller = await import("../../../../src/controllers/standalone/branding-controller.js");
  });

  describe("getBrandingController", () => {
    it("should return 200 with branding data", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const mockBranding = {
        id: "branding-123",
        business_id: "business-123",
        primary_color: "#1a73e8",
        secondary_color: "#4285f4",
        accent_color: "#ea4335",
        logo_url: "https://s3.amazonaws.com/logos/logo.png",
        invoice_header_text: "Custom Header",
        invoice_footer_text: "Thank you for your business!",
      };
      (brandingService.getBrandingService as jest.Mock<any>).mockResolvedValue(mockBranding);

      await controller.getBrandingController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockBranding,
        })
      );
    });

    it("should return 200 with null when no branding exists", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      (brandingService.getBrandingService as jest.Mock<any>).mockResolvedValue(null);

      await controller.getBrandingController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: null,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      await controller.getBrandingController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        })
      );
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const error = new Error("Database error");
      (brandingService.getBrandingService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getBrandingController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("updateBrandingController", () => {
    it("should return 200 on successful update", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        business_id: "business-123",
        primary_color: "#ff5722",
        secondary_color: "#ff7043",
        invoice_header_text: "Updated Header",
      };

      const mockUpdated = { id: "branding-123", ...req.body };
      (brandingService.upsertBrandingService as jest.Mock<any>).mockResolvedValue(mockUpdated);

      await controller.updateBrandingController(req, res, next);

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
      req.body = { primary_color: "#ff5722" };

      await controller.updateBrandingController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123", primary_color: "#ff5722" };

      const error = new Error("Update failed");
      (brandingService.upsertBrandingService as jest.Mock<any>).mockRejectedValue(error);

      await controller.updateBrandingController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("uploadLogoController", () => {
    it("should return 200 on successful logo upload", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };
      (req as any).files = {
        logo: {
          name: "logo.png",
          mimetype: "image/png",
          data: Buffer.from("fake-image-data"),
          size: 1024,
        },
      };

      const mockFileRecord = { id: "file-123", url: "https://s3.amazonaws.com/logos/logo.png" };
      (filesService.uploadFileService as jest.Mock<any>).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      const mockBranding = {
        id: "branding-123",
        logo_url: mockFileRecord.url,
      };
      (brandingService.updateLogoService as jest.Mock<any>).mockResolvedValue(mockBranding);

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockBranding,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {};

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "business_id is required",
        })
      );
    });

    it("should return 400 when no file is uploaded", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };
      (req as any).files = null;

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Logo file is required",
        })
      );
    });

    it("should return 400 for invalid file type", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };
      (req as any).files = {
        logo: {
          name: "document.pdf",
          mimetype: "application/pdf",
          data: Buffer.from("fake-pdf-data"),
          size: 1024,
        },
      };

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "Invalid file type. Allowed: PNG, JPG, SVG, WebP",
        })
      );
    });

    it("should accept JPEG files", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };
      (req as any).files = {
        logo: {
          name: "logo.jpg",
          mimetype: "image/jpeg",
          data: Buffer.from("fake-image-data"),
          size: 1024,
        },
      };

      const mockFileRecord = { id: "file-123", url: "https://s3.amazonaws.com/logos/logo.jpg" };
      (filesService.uploadFileService as jest.Mock<any>).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      const mockBranding = { id: "branding-123", logo_url: mockFileRecord.url };
      (brandingService.updateLogoService as jest.Mock<any>).mockResolvedValue(mockBranding);

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should accept SVG files", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };
      (req as any).files = {
        logo: {
          name: "logo.svg",
          mimetype: "image/svg+xml",
          data: Buffer.from("fake-svg-data"),
          size: 512,
        },
      };

      const mockFileRecord = { id: "file-123", url: "https://s3.amazonaws.com/logos/logo.svg" };
      (filesService.uploadFileService as jest.Mock<any>).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      const mockBranding = { id: "branding-123", logo_url: mockFileRecord.url };
      (brandingService.updateLogoService as jest.Mock<any>).mockResolvedValue(mockBranding);

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should accept WebP files", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };
      (req as any).files = {
        logo: {
          name: "logo.webp",
          mimetype: "image/webp",
          data: Buffer.from("fake-webp-data"),
          size: 1024,
        },
      };

      const mockFileRecord = { id: "file-123", url: "https://s3.amazonaws.com/logos/logo.webp" };
      (filesService.uploadFileService as jest.Mock<any>).mockResolvedValue({
        fileRecord: mockFileRecord,
      });

      const mockBranding = { id: "branding-123", logo_url: mockFileRecord.url };
      (brandingService.updateLogoService as jest.Mock<any>).mockResolvedValue(mockBranding);

      await controller.uploadLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  describe("removeLogoController", () => {
    it("should return 200 on successful logo removal", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };

      const mockBranding = {
        id: "branding-123",
        logo_url: null,
      };
      (brandingService.removeLogoService as jest.Mock<any>).mockResolvedValue(mockBranding);

      await controller.removeLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockBranding,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {};

      await controller.removeLogoController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123" };

      const error = new Error("Remove failed");
      (brandingService.removeLogoService as jest.Mock<any>).mockRejectedValue(error);

      await controller.removeLogoController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("getPaymentSettingsController", () => {
    it("should return 200 with payment settings", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const mockSettings = {
        id: "settings-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_xxx",
        has_stripe_secret: true,
        paypal_enabled: false,
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 48,
      };
      (brandingService.getPaymentSettingsService as jest.Mock<any>).mockResolvedValue(mockSettings);

      await controller.getPaymentSettingsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: mockSettings,
        })
      );
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = {};

      await controller.getPaymentSettingsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.query = { business_id: "business-123" };

      const error = new Error("Database error");
      (brandingService.getPaymentSettingsService as jest.Mock<any>).mockRejectedValue(error);

      await controller.getPaymentSettingsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("updatePaymentSettingsController", () => {
    it("should return 200 on successful update with sanitized response", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = {
        business_id: "business-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_new",
        stripe_secret_key: "sk_test_new",
        payment_link_expiry_hours: 72,
      };

      const mockUpdated = {
        id: "settings-123",
        stripe_enabled: true,
        stripe_publishable_key: "pk_test_new",
        stripe_secret_key_encrypted: "encrypted_secret",
        paypal_enabled: false,
        paypal_client_id: null,
        paypal_secret_encrypted: null,
        paypal_mode: "sandbox",
        bank_transfer_enabled: true,
        payment_link_expiry_hours: 72,
      };
      (brandingService.updatePaymentSettingsService as jest.Mock<any>).mockResolvedValue(
        mockUpdated
      );

      await controller.updatePaymentSettingsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      // Check that secrets are not exposed in response
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            has_stripe_secret: true,
            has_paypal_secret: false,
          }),
        })
      );
      // Verify raw encrypted secrets are not in response
      const responseCall = (res.json as jest.Mock<any>).mock.calls[0][0];
      expect(responseCall.data.stripe_secret_key_encrypted).toBeUndefined();
      expect(responseCall.data.paypal_secret_encrypted).toBeUndefined();
    });

    it("should return 400 when business_id is missing", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { stripe_enabled: true };

      await controller.updatePaymentSettingsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
    });

    it("should pass error to next on service failure", async () => {
      const { req, res, next } = createMockReqRes();
      req.body = { business_id: "business-123", stripe_enabled: true };

      const error = new Error("Update failed");
      (brandingService.updatePaymentSettingsService as jest.Mock<any>).mockRejectedValue(error);

      await controller.updatePaymentSettingsController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
