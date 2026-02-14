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

// Mock the company settings service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCompanySettings: jest.fn() as jest.Mock<any>,
  updateCompanySettings: jest.fn() as jest.Mock<any>,
  updateLogoFile: jest.fn() as jest.Mock<any>,
  updateFaviconFile: jest.fn() as jest.Mock<any>,
  getCancellationPolicySettings: jest.fn() as jest.Mock<any>,
  updateCancellationPolicySettings: jest.fn() as jest.Mock<any>,
}));

// Mock file upload service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/file-upload-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn() as jest.Mock<any>,
  deleteFileService: jest.fn() as jest.Mock<any>,
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode: number;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
      this.statusCode = 400;
    }
  },
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn().mockReturnValue("de"),
  createResponseMessages: jest.fn().mockReturnValue({
    general: {
      dataSaved: () => "Daten gespeichert",
    },
    file: {
      fileUploaded: () => "Datei hochgeladen",
      fileDeleted: () => "Datei gelöscht",
    },
    error: {
      file: {
        noFileUploaded: () => "Keine Datei hochgeladen",
        fileTooLarge: () => "Datei zu groß",
        invalidFileType: () => "Ungültiger Dateityp",
      },
    },
  }),
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    body?: Record<string, any>;
    files?: Record<string, any> | null;
  } = {}
) {
  const req = {
    body: overrides.body || {},
    files: overrides.files !== undefined ? overrides.files : null,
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
// Company Settings Controller Tests
// ============================================================================

describe("Company Settings Controller", () => {
  let companySettingsService: any;
  let fileUploadService: any;
  let controller: any;

  const mockSettings = {
    id: "settings-1",
    company_name: "Fahrschule Mustermann",
    email: "info@fahrschule.de",
    phone: "+49 123 456789",
    address: "Musterstraße 1, 12345 Berlin",
    logo_file_id: null,
    favicon_file_id: null,
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    companySettingsService = await import(
      "../../../../src/services/db/fahrschule/companySettings.js"
    );
    fileUploadService = await import(
      "../../../../src/services/db/fahrschule/file-upload-service.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/companySettingsController.js"
    );
  });

  // ==========================================================================
  // GET /company-settings
  // ==========================================================================

  describe("getCompanySettings", () => {
    it("should return company settings with 200 status", async () => {
      const { req, res, next } = createMockReqRes();

      (companySettingsService.getCompanySettings as jest.Mock).mockResolvedValue(mockSettings);

      await controller.getCompanySettings(req, res, next);

      expect(companySettingsService.getCompanySettings).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(mockSettings);
      expect(next).not.toHaveBeenCalled();
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (companySettingsService.getCompanySettings as jest.Mock).mockRejectedValue(error);

      await controller.getCompanySettings(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PUT /company-settings
  // ==========================================================================

  describe("updateCompanySettings", () => {
    it("should update company settings and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        body: {
          company_name: "Neue Fahrschule",
          email: "neu@fahrschule.de",
        },
      });

      const updatedSettings = {
        ...mockSettings,
        company_name: "Neue Fahrschule",
        email: "neu@fahrschule.de",
      };

      (companySettingsService.updateCompanySettings as jest.Mock).mockResolvedValue(updatedSettings);

      await controller.updateCompanySettings(req, res, next);

      expect(companySettingsService.updateCompanySettings).toHaveBeenCalledWith(req.body);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        data: updatedSettings,
        message: "Daten gespeichert",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { company_name: "Test" },
      });
      const error = new Error("Database error");

      (companySettingsService.updateCompanySettings as jest.Mock).mockRejectedValue(error);

      await controller.updateCompanySettings(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // POST /company-settings/logo
  // ==========================================================================

  describe("uploadLogo", () => {
    it("should upload logo and return 200", async () => {
      const mockFile = {
        name: "logo.png",
        data: Buffer.from("fake-image-data"),
        mimetype: "image/png",
        size: 1024,
      };
      const { req, res, next } = createMockReqRes({
        files: { logo: mockFile },
      });

      const updatedSettings = { ...mockSettings, logo_file_id: "file-123" };

      (companySettingsService.getCompanySettings as jest.Mock).mockResolvedValue(mockSettings);
      (fileUploadService.uploadFileService as jest.Mock).mockResolvedValue({
        fileRecord: { id: "file-123" },
      });
      (companySettingsService.updateLogoFile as jest.Mock).mockResolvedValue(updatedSettings);

      await controller.uploadLogo(req, res, next);

      expect(fileUploadService.uploadFileService).toHaveBeenCalledWith({
        file: mockFile,
      });
      expect(companySettingsService.updateLogoFile).toHaveBeenCalledWith("file-123");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        data: updatedSettings,
        message: "Datei hochgeladen",
      });
    });

    it("should throw BadRequestError when no file is uploaded", async () => {
      const { req, res, next } = createMockReqRes({
        files: null,
      });

      try {
        await controller.uploadLogo(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
        expect(error.message).toBe("Keine Datei hochgeladen");
      }
    });

    it("should throw BadRequestError when file is too large", async () => {
      const mockFile = {
        name: "logo.png",
        data: Buffer.from("fake-image-data"),
        mimetype: "image/png",
        size: 10 * 1024 * 1024, // 10 MB
      };
      const { req, res, next } = createMockReqRes({
        files: { logo: mockFile },
      });

      try {
        await controller.uploadLogo(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
        expect(error.message).toBe("Datei zu groß");
      }
    });

    it("should throw BadRequestError for invalid file type", async () => {
      const mockFile = {
        name: "document.pdf",
        data: Buffer.from("fake-pdf-data"),
        mimetype: "application/pdf",
        size: 1024,
      };
      const { req, res, next } = createMockReqRes({
        files: { logo: mockFile },
      });

      try {
        await controller.uploadLogo(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
        expect(error.message).toBe("Ungültiger Dateityp");
      }
    });

    it("should delete old logo before uploading new one", async () => {
      const mockFile = {
        name: "logo.png",
        data: Buffer.from("fake-image-data"),
        mimetype: "image/png",
        size: 1024,
      };
      const { req, res, next } = createMockReqRes({
        files: { logo: mockFile },
      });

      const settingsWithLogo = { ...mockSettings, logo_file_id: "old-file-123" };
      const updatedSettings = { ...mockSettings, logo_file_id: "new-file-456" };

      (companySettingsService.getCompanySettings as jest.Mock).mockResolvedValue(settingsWithLogo);
      (fileUploadService.deleteFileService as jest.Mock).mockResolvedValue(undefined);
      (fileUploadService.uploadFileService as jest.Mock).mockResolvedValue({
        fileRecord: { id: "new-file-456" },
      });
      (companySettingsService.updateLogoFile as jest.Mock).mockResolvedValue(updatedSettings);

      await controller.uploadLogo(req, res, next);

      expect(fileUploadService.deleteFileService).toHaveBeenCalledWith("old-file-123");
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  // ==========================================================================
  // DELETE /company-settings/logo
  // ==========================================================================

  describe("deleteLogo", () => {
    it("should delete logo and return 200", async () => {
      const { req, res, next } = createMockReqRes();

      const settingsWithLogo = { ...mockSettings, logo_file_id: "file-123" };
      const updatedSettings = { ...mockSettings, logo_file_id: null };

      (companySettingsService.getCompanySettings as jest.Mock)
        .mockResolvedValueOnce(settingsWithLogo)
        .mockResolvedValueOnce(updatedSettings);
      (companySettingsService.updateLogoFile as jest.Mock).mockResolvedValue(undefined);
      (fileUploadService.deleteFileService as jest.Mock).mockResolvedValue(undefined);

      await controller.deleteLogo(req, res, next);

      expect(companySettingsService.updateLogoFile).toHaveBeenCalledWith(null);
      expect(fileUploadService.deleteFileService).toHaveBeenCalledWith("file-123");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        data: updatedSettings,
        message: "Datei gelöscht",
      });
    });

    it("should handle case when no logo exists", async () => {
      const { req, res, next } = createMockReqRes();

      (companySettingsService.getCompanySettings as jest.Mock).mockResolvedValue(mockSettings);

      await controller.deleteLogo(req, res, next);

      expect(companySettingsService.updateLogoFile).not.toHaveBeenCalled();
      expect(fileUploadService.deleteFileService).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });

  // ==========================================================================
  // POST /company-settings/favicon
  // ==========================================================================

  describe("uploadFavicon", () => {
    it("should upload favicon and return 200", async () => {
      const mockFile = {
        name: "favicon.ico",
        data: Buffer.from("fake-image-data"),
        mimetype: "image/png",
        size: 512,
      };
      const { req, res, next } = createMockReqRes({
        files: { favicon: mockFile },
      });

      const updatedSettings = { ...mockSettings, favicon_file_id: "file-789" };

      (companySettingsService.getCompanySettings as jest.Mock).mockResolvedValue(mockSettings);
      (fileUploadService.uploadFileService as jest.Mock).mockResolvedValue({
        fileRecord: { id: "file-789" },
      });
      (companySettingsService.updateFaviconFile as jest.Mock).mockResolvedValue(updatedSettings);

      await controller.uploadFavicon(req, res, next);

      expect(fileUploadService.uploadFileService).toHaveBeenCalledWith({
        file: mockFile,
      });
      expect(companySettingsService.updateFaviconFile).toHaveBeenCalledWith("file-789");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should throw BadRequestError when no file is uploaded", async () => {
      const { req, res, next } = createMockReqRes({
        files: null,
      });

      try {
        await controller.uploadFavicon(req, res, next);
      } catch (error: any) {
        expect(error.name).toBe("BadRequestError");
      }
    });
  });

  // ==========================================================================
  // DELETE /company-settings/favicon
  // ==========================================================================

  describe("deleteFavicon", () => {
    it("should delete favicon and return 200", async () => {
      const { req, res, next } = createMockReqRes();

      const settingsWithFavicon = { ...mockSettings, favicon_file_id: "file-789" };
      const updatedSettings = { ...mockSettings, favicon_file_id: null };

      (companySettingsService.getCompanySettings as jest.Mock)
        .mockResolvedValueOnce(settingsWithFavicon)
        .mockResolvedValueOnce(updatedSettings);
      (companySettingsService.updateFaviconFile as jest.Mock).mockResolvedValue(undefined);
      (fileUploadService.deleteFileService as jest.Mock).mockResolvedValue(undefined);

      await controller.deleteFavicon(req, res, next);

      expect(companySettingsService.updateFaviconFile).toHaveBeenCalledWith(null);
      expect(fileUploadService.deleteFileService).toHaveBeenCalledWith("file-789");
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("should handle case when no favicon exists", async () => {
      const { req, res, next } = createMockReqRes();

      (companySettingsService.getCompanySettings as jest.Mock).mockResolvedValue(mockSettings);

      await controller.deleteFavicon(req, res, next);

      expect(companySettingsService.updateFaviconFile).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
    });
  });
});
