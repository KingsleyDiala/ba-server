import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock appError
jest.unstable_mockModule("../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

// Mock document layout service
jest.unstable_mockModule(
  "../../../src/services/db/fahrschule/document-layout-service.js",
  () => ({
    __esModule: true,
    updateDocumentLayoutConfigService: jest.fn(),
    getDocumentLayoutConfigService: jest.fn(),
    getDefaultPageMargins: jest.fn(() => ({ top: 72, right: 72, bottom: 72, left: 72 })),
    LOGO_MAX_FILE_SIZE: 5 * 1024 * 1024,
    ALLOWED_IMAGE_TYPES: ["image/png", "image/jpeg", "image/gif"],
    LOGO_FORM_FIELD_NAME: "logo",
    SIGNATURE_MAX_FILE_SIZE: 2 * 1024 * 1024,
    SIGNATURE_FORM_FIELD_NAME: "signature",
    MARGIN_MIN_VALUE: 0,
    MARGIN_MAX_VALUE: 500,
    POINTS_PER_INCH: 72,
  })
);

// Mock document layout translations
jest.unstable_mockModule("../../../src/utils/document-layout-translations.js", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    logo_positions: {
      TOP_LEFT: "Top Left",
      TOP_CENTER: "Top Center",
      TOP_RIGHT: "Top Right",
    },
    logo_types: {
      SQUARE: "Square",
      HORIZONTAL: "Horizontal",
      VERTICAL: "Vertical",
    },
  })),
}));

// Import mocked services
const documentLayoutService = (await import(
  "../../../src/services/db/fahrschule/document-layout-service.js"
)) as any;
const { BadRequestError } = await import("../../../src/middleware/appError.js");

// Import controller functions
const {
  updateDocumentLayoutConfig,
  getDocumentLayoutConfig,
  getDocumentLayoutDefaults,
} = await import("../../../src/controllers/document-layout-controller.js");

describe("Document Layout Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockLayoutConfig = {
    id: "config-1",
    logo_url: "https://example.com/logo.png",
    logo_type: "SQUARE",
    logo_position: "TOP_LEFT",
    page_margins: { top: 72, right: 72, bottom: 72, left: 72 },
    signature_url: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      files: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getDocumentLayoutConfig", () => {
    it("should return the current layout configuration", async () => {
      documentLayoutService.getDocumentLayoutConfigService.mockResolvedValue(
        mockLayoutConfig
      );

      await getDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(
        documentLayoutService.getDocumentLayoutConfigService
      ).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockLayoutConfig,
      });
    });

    it("should call next on error", async () => {
      const error = new Error("Database error");
      documentLayoutService.getDocumentLayoutConfigService.mockRejectedValue(
        error
      );

      await getDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("updateDocumentLayoutConfig", () => {
    it("should update layout configuration with valid data", async () => {
      mockReq.body = {
        logo_position: "TOP_CENTER",
        page_margins: { top: 50, right: 50, bottom: 50, left: 50 },
      };
      const updatedConfig = {
        ...mockLayoutConfig,
        logo_position: "TOP_CENTER",
        page_margins: { top: 50, right: 50, bottom: 50, left: 50 },
      };
      documentLayoutService.updateDocumentLayoutConfigService.mockResolvedValue(
        updatedConfig
      );

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(
        documentLayoutService.updateDocumentLayoutConfigService
      ).toHaveBeenCalledWith({
        data: {
          logo_position: "TOP_CENTER",
          page_margins: { top: 50, right: 50, bottom: 50, left: 50 },
        },
        logoFile: undefined,
        signatureFile: undefined,
        removeSignature: false,
      });
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Document layout configuration updated successfully",
        data: updatedConfig,
      });
    });

    it("should parse page_margins from JSON string", async () => {
      mockReq.body = {
        page_margins: '{"top": 100, "right": 100, "bottom": 100, "left": 100}',
      };
      documentLayoutService.updateDocumentLayoutConfigService.mockResolvedValue(
        mockLayoutConfig
      );

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      const callArg =
        documentLayoutService.updateDocumentLayoutConfigService.mock.calls[0][0];
      expect(callArg.data.page_margins).toEqual({
        top: 100,
        right: 100,
        bottom: 100,
        left: 100,
      });
    });

    it("should throw BadRequestError for invalid JSON page_margins", async () => {
      mockReq.body = {
        page_margins: "invalid json",
      };

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Invalid page_margins format - must be a valid JSON object",
        })
      );
    });

    it("should throw BadRequestError for invalid logo position", async () => {
      mockReq.body = {
        logo_position: "INVALID_POSITION",
      };

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Invalid logo position",
        })
      );
    });

    it("should throw BadRequestError for invalid page margins values", async () => {
      mockReq.body = {
        page_margins: { top: 1000, right: 50, bottom: 50, left: 50 },
      };

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Invalid page margins - values must be between 0 and 500 points",
        })
      );
    });

    it("should handle logo file upload", async () => {
      mockReq.body = { logo_position: "TOP_LEFT" };
      mockReq.files = {
        logo: {
          name: "logo.png",
          data: Buffer.from("test"),
          mimetype: "image/png",
          size: 1024,
        },
      };
      documentLayoutService.updateDocumentLayoutConfigService.mockResolvedValue(
        mockLayoutConfig
      );

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      const callArg =
        documentLayoutService.updateDocumentLayoutConfigService.mock.calls[0][0];
      expect(callArg.logoFile).toBeDefined();
      expect(callArg.logoFile.name).toBe("logo.png");
    });

    it("should throw BadRequestError for oversized logo file", async () => {
      mockReq.body = {};
      mockReq.files = {
        logo: {
          name: "large-logo.png",
          data: Buffer.alloc(10 * 1024 * 1024),
          mimetype: "image/png",
          size: 10 * 1024 * 1024,
        },
      };

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("Logo file size exceeds maximum"),
        })
      );
    });

    it("should throw BadRequestError for invalid logo file type", async () => {
      mockReq.body = {};
      mockReq.files = {
        logo: {
          name: "document.pdf",
          data: Buffer.from("test"),
          mimetype: "application/pdf",
          size: 1024,
        },
      };

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("Invalid logo file type"),
        })
      );
    });

    it("should handle signature file upload", async () => {
      mockReq.body = {};
      mockReq.files = {
        signature: {
          name: "signature.png",
          data: Buffer.from("test"),
          mimetype: "image/png",
          size: 1024,
        },
      };
      documentLayoutService.updateDocumentLayoutConfigService.mockResolvedValue(
        mockLayoutConfig
      );

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      const callArg =
        documentLayoutService.updateDocumentLayoutConfigService.mock.calls[0][0];
      expect(callArg.signatureFile).toBeDefined();
      expect(callArg.signatureFile.name).toBe("signature.png");
    });

    it("should throw BadRequestError for non-PNG signature file", async () => {
      mockReq.body = {};
      mockReq.files = {
        signature: {
          name: "signature.jpg",
          data: Buffer.from("test"),
          mimetype: "image/jpeg",
          size: 1024,
        },
      };

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Invalid signature file type. Only PNG images are allowed",
        })
      );
    });

    it("should handle remove_signature flag", async () => {
      mockReq.body = { remove_signature: "true" };
      documentLayoutService.updateDocumentLayoutConfigService.mockResolvedValue(
        mockLayoutConfig
      );

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      const callArg =
        documentLayoutService.updateDocumentLayoutConfigService.mock.calls[0][0];
      expect(callArg.removeSignature).toBe(true);
    });

    it("should handle array of logo files (take first)", async () => {
      mockReq.body = {};
      mockReq.files = {
        logo: [
          {
            name: "logo1.png",
            data: Buffer.from("test1"),
            mimetype: "image/png",
            size: 1024,
          },
          {
            name: "logo2.png",
            data: Buffer.from("test2"),
            mimetype: "image/png",
            size: 1024,
          },
        ],
      };
      documentLayoutService.updateDocumentLayoutConfigService.mockResolvedValue(
        mockLayoutConfig
      );

      await updateDocumentLayoutConfig(mockReq, mockRes, mockNext);

      const callArg =
        documentLayoutService.updateDocumentLayoutConfigService.mock.calls[0][0];
      expect(callArg.logoFile.name).toBe("logo1.png");
    });
  });

  describe("getDocumentLayoutDefaults", () => {
    it("should return default layout configuration options", async () => {
      await getDocumentLayoutDefaults(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Default layout configuration options retrieved successfully",
        data: expect.objectContaining({
          default_page_margins: { top: 72, right: 72, bottom: 72, left: 72 },
          default_logo_position: "TOP_LEFT",
          logo_types: expect.arrayContaining(["SQUARE", "HORIZONTAL", "VERTICAL"]),
          logo_positions: expect.arrayContaining([
            "TOP_LEFT",
            "TOP_CENTER",
            "TOP_RIGHT",
          ]),
          max_logo_file_size: 5 * 1024 * 1024,
          max_signature_file_size: 2 * 1024 * 1024,
          allowed_image_types: expect.arrayContaining(["image/png", "image/jpeg"]),
          margin_constraints: expect.objectContaining({
            min_value: 0,
            max_value: 500,
            unit: "points",
          }),
        }),
      });
    });

    it("should include translations for the requested language", async () => {
      mockReq.getLanguage = jest.fn().mockReturnValue("de");

      await getDocumentLayoutDefaults(mockReq, mockRes, mockNext);

      const responseData = mockRes.json.mock.calls[0][0].data;
      expect(responseData.translations).toBeDefined();
      expect(responseData.translations.language).toBe("de");
    });

    it("should call next on error", async () => {
      mockReq.getLanguage = () => {
        throw new Error("Language error");
      };

      await getDocumentLayoutDefaults(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
    });
  });
});
