import { jest } from "@jest/globals";

// Mock BadRequestError class
class MockBadRequestError extends Error {
  statusCode: number;
  errors: any[];
  constructor(message: string, errors: any[] = []) {
    super(message);
    this.name = "BadRequestError";
    this.statusCode = 400;
    this.errors = errors;
  }
}

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock appError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: MockBadRequestError,
}));

// Mock validation translation helper with language support
jest.unstable_mockModule("../../../../src/utils/validation-translation-helper.js", () => ({
  __esModule: true,
  createValidationMessages: jest.fn((language: string = "en") => ({
    file: {
      nameRequired: () =>
        language === "de" ? "Dateiname ist erforderlich" : "File name is required",
      typeRequired: () =>
        language === "de" ? "Dateityp ist erforderlich" : "File type is required",
      sizeMustBeNumber: () =>
        language === "de" ? "Dateigr\u00f6\u00dfe muss eine Zahl sein" : "File size must be a number",
    },
    url: {
      invalid: () => (language === "de" ? "Ung\u00fcltige URL" : "Invalid URL"),
      appUrlInvalid: () =>
        language === "de" ? "Ung\u00fcltige App-URL" : "Invalid app URL",
    },
    general: {
      atLeastOneField: () =>
        language === "de"
          ? "Mindestens ein Feld muss angegeben werden"
          : "At least one field is required",
      validationFailed: () =>
        language === "de" ? "Validierung fehlgeschlagen" : "Validation failed",
    },
  })),
}));

// Import the middleware after mocking
const {
  createImageValidatorMiddleware,
  updateImageValidatorMiddleware,
  deleteImageValidatorMiddleware,
} = await import(
  "../../../../src/middleware/validators/fahrschule/uploadMiddleware.js"
);

describe("Upload Middleware Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("createImageValidatorMiddleware", () => {
    const validImageData = {
      file_name: "test-image.jpg",
      file_type: "image/jpeg",
      file_size: 1024000,
      url: "https://example.com/images/test-image.jpg",
    };

    describe("Valid Input", () => {
      it("should pass validation with valid image data", async () => {
        mockReq.body = validImageData;

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with optional app_url", async () => {
        mockReq.body = {
          ...validImageData,
          app_url: "https://app.example.com/images/test.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with optional file_hash", async () => {
        mockReq.body = {
          ...validImageData,
          file_hash: "abc123def456",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with all optional fields", async () => {
        mockReq.body = {
          ...validImageData,
          app_url: "https://app.example.com/images/test.jpg",
          file_hash: "sha256-abc123",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with different valid image types", async () => {
        const imageTypes = ["image/png", "image/gif", "image/webp", "application/pdf"];

        for (const fileType of imageTypes) {
          mockReq.body = {
            ...validImageData,
            file_type: fileType,
          };

          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

          expect(mockNext).toHaveBeenCalled();
          mockNext.mockClear();
        }
      });

      it("should pass validation with integer file size", async () => {
        mockReq.body = {
          ...validImageData,
          file_size: 500000,
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with https URL", async () => {
        mockReq.body = {
          ...validImageData,
          url: "https://s3.amazonaws.com/bucket/image.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input - Missing Required Fields", () => {
      it("should fail validation when file_name is missing", async () => {
        const { file_name, ...bodyWithoutFileName } = validImageData;
        mockReq.body = bodyWithoutFileName;

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation when file_type is missing", async () => {
        const { file_type, ...bodyWithoutFileType } = validImageData;
        mockReq.body = bodyWithoutFileType;

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation when file_size is missing", async () => {
        const { file_size, ...bodyWithoutFileSize } = validImageData;
        mockReq.body = bodyWithoutFileSize;

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation when url is missing", async () => {
        const { url, ...bodyWithoutUrl } = validImageData;
        mockReq.body = bodyWithoutUrl;

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with empty body", async () => {
        mockReq.body = {};

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Invalid Input - Invalid Values", () => {
      it("should fail validation with empty file_name", async () => {
        mockReq.body = {
          ...validImageData,
          file_name: "",
        };

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with empty file_type", async () => {
        mockReq.body = {
          ...validImageData,
          file_type: "",
        };

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with non-numeric file_size", async () => {
        mockReq.body = {
          ...validImageData,
          file_size: "not-a-number",
        };

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with invalid url format", async () => {
        mockReq.body = {
          ...validImageData,
          url: "not-a-valid-url",
        };

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with invalid app_url format", async () => {
        mockReq.body = {
          ...validImageData,
          app_url: "invalid-app-url",
        };

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with null file_name", async () => {
        mockReq.body = {
          ...validImageData,
          file_name: null,
        };

        await expect(async () => {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Localization", () => {
      it("should use English error messages by default", async () => {
        mockReq.body = {};
        mockReq.getLanguage = jest.fn().mockReturnValue("en");

        try {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
          fail("Should have thrown an error");
        } catch (error: any) {
          expect(error.message).toBe("Validation failed");
        }
      });

      it("should use German error messages when language is de", async () => {
        mockReq.body = {};
        mockReq.getLanguage = jest.fn().mockReturnValue("de");

        try {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
          fail("Should have thrown an error");
        } catch (error: any) {
          expect(error.message).toBe("Validierung fehlgeschlagen");
        }
      });

      it("should handle missing getLanguage function gracefully", async () => {
        mockReq.body = {};
        mockReq.getLanguage = undefined;

        try {
          await createImageValidatorMiddleware(mockReq, mockRes, mockNext);
          fail("Should have thrown an error");
        } catch (error: any) {
          expect(error.message).toBe("Validation failed");
        }
      });
    });
  });

  describe("updateImageValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with single field update", async () => {
        mockReq.body = {
          file_name: "updated-image.jpg",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with multiple fields update", async () => {
        mockReq.body = {
          file_name: "updated.jpg",
          file_type: "image/png",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with url update", async () => {
        mockReq.body = {
          url: "https://example.com/new-image.jpg",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with app_url update", async () => {
        mockReq.body = {
          app_url: "https://app.example.com/new-image.jpg",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with file_hash update", async () => {
        mockReq.body = {
          file_hash: "new-hash-value",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with file_size update", async () => {
        mockReq.body = {
          file_size: 2048000,
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with deleted_at field", async () => {
        mockReq.body = {
          deleted_at: "2025-01-15T00:00:00Z",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with archived_at field", async () => {
        mockReq.body = {
          archived_at: "2025-01-15T00:00:00Z",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with all fields", async () => {
        mockReq.body = {
          file_name: "updated.jpg",
          file_type: "image/png",
          file_size: 2048000,
          url: "https://example.com/updated.jpg",
          app_url: "https://app.example.com/updated.jpg",
          file_hash: "updated-hash",
          deleted_at: "2025-01-15T00:00:00Z",
          archived_at: "2025-01-15T00:00:00Z",
        };

        await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should fail validation with empty body", async () => {
        mockReq.body = {};

        await expect(async () => {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with all undefined values", async () => {
        mockReq.body = {
          file_name: undefined,
          file_type: undefined,
        };

        await expect(async () => {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with invalid url format", async () => {
        mockReq.body = {
          url: "not-a-valid-url",
        };

        await expect(async () => {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with invalid app_url format", async () => {
        mockReq.body = {
          app_url: "invalid-app-url",
        };

        await expect(async () => {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with non-numeric file_size", async () => {
        mockReq.body = {
          file_size: "not-a-number",
        };

        await expect(async () => {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with empty string for file_name", async () => {
        mockReq.body = {
          file_name: "",
        };

        await expect(async () => {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });

    describe("Localization", () => {
      it("should use English error messages for empty body by default", async () => {
        mockReq.body = {};
        mockReq.getLanguage = jest.fn().mockReturnValue("en");

        try {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
          fail("Should have thrown an error");
        } catch (error: any) {
          expect(error.message).toBe("Validation failed");
        }
      });

      it("should use German error messages when language is de", async () => {
        mockReq.body = {};
        mockReq.getLanguage = jest.fn().mockReturnValue("de");

        try {
          await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);
          fail("Should have thrown an error");
        } catch (error: any) {
          expect(error.message).toBe("Validierung fehlgeschlagen");
        }
      });
    });
  });

  describe("deleteImageValidatorMiddleware", () => {
    describe("Valid Input", () => {
      it("should pass validation with empty body", async () => {
        mockReq.body = {};

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with ids array", async () => {
        mockReq.body = {
          ids: [1, 2, 3],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single id", async () => {
        mockReq.body = {
          ids: [1],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with urls array", async () => {
        mockReq.body = {
          urls: [
            "https://example.com/image1.jpg",
            "https://example.com/image2.jpg",
          ],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with single url", async () => {
        mockReq.body = {
          urls: ["https://example.com/image1.jpg"],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with both ids and urls", async () => {
        mockReq.body = {
          ids: [1, 2],
          urls: ["https://example.com/image.jpg"],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with empty ids array", async () => {
        mockReq.body = {
          ids: [],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with empty urls array", async () => {
        mockReq.body = {
          urls: [],
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with large number of ids", async () => {
        mockReq.body = {
          ids: Array.from({ length: 100 }, (_, i) => i + 1),
        };

        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should pass validation with negative integer ids", async () => {
        mockReq.body = {
          ids: [-1, -2, -3],
        };

        // Negative integers are still integers
        await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Invalid Input", () => {
      it("should fail validation with non-integer ids", async () => {
        mockReq.body = {
          ids: [1.5, 2.7],
        };

        await expect(async () => {
          await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with string ids", async () => {
        mockReq.body = {
          ids: ["string-id-1", "string-id-2"],
        };

        await expect(async () => {
          await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with mixed id types", async () => {
        mockReq.body = {
          ids: [1, "two", 3],
        };

        await expect(async () => {
          await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with non-string urls", async () => {
        mockReq.body = {
          urls: [123, 456],
        };

        await expect(async () => {
          await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with ids as string instead of array", async () => {
        mockReq.body = {
          ids: "1,2,3",
        };

        await expect(async () => {
          await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });

      it("should fail validation with urls as string instead of array", async () => {
        mockReq.body = {
          urls: "https://example.com/image.jpg",
        };

        await expect(async () => {
          await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);
        }).rejects.toThrow(MockBadRequestError);
        expect(mockNext).not.toHaveBeenCalled();
      });
    });
  });

  describe("Edge Cases", () => {
    describe("createImageValidatorMiddleware", () => {
      it("should handle very long file names", async () => {
        mockReq.body = {
          file_name: "a".repeat(1000) + ".jpg",
          file_type: "image/jpeg",
          file_size: 1024,
          url: "https://example.com/image.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle file names with special characters", async () => {
        mockReq.body = {
          file_name: "test-image_2025 (1).jpg",
          file_type: "image/jpeg",
          file_size: 1024,
          url: "https://example.com/image.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle German characters in file names", async () => {
        mockReq.body = {
          file_name: "Pr\u00fcfungsnachweis_\u00c4nderung.jpg",
          file_type: "image/jpeg",
          file_size: 1024,
          url: "https://example.com/image.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle zero file size", async () => {
        mockReq.body = {
          file_name: "empty.jpg",
          file_type: "image/jpeg",
          file_size: 0,
          url: "https://example.com/empty.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle very large file sizes", async () => {
        mockReq.body = {
          file_name: "large-file.jpg",
          file_type: "image/jpeg",
          file_size: 10737418240, // 10GB
          url: "https://example.com/large.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle URL with query parameters", async () => {
        mockReq.body = {
          file_name: "image.jpg",
          file_type: "image/jpeg",
          file_size: 1024,
          url: "https://example.com/image.jpg?token=abc123&expires=123456",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });

      it("should handle AWS S3 URL format", async () => {
        mockReq.body = {
          file_name: "image.jpg",
          file_type: "image/jpeg",
          file_size: 1024,
          url: "https://bucket-name.s3.eu-central-1.amazonaws.com/folder/image.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
      });
    });

    describe("Body Transformation", () => {
      it("should transform request body with parsed data", async () => {
        mockReq.body = {
          file_name: "  test.jpg  ",
          file_type: "image/jpeg",
          file_size: 1024,
          url: "https://example.com/test.jpg",
        };

        await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledTimes(1);
        // Body should be assigned with parsed data
        expect(mockReq.body).toBeDefined();
      });
    });
  });

  describe("Driving School Specific Use Cases", () => {
    it("should validate student document upload", async () => {
      mockReq.body = {
        file_name: "f\u00fchrerschein-antrag.pdf",
        file_type: "application/pdf",
        file_size: 245760,
        url: "https://s3.amazonaws.com/fahrschule/documents/fuehrerschein-antrag.pdf",
      };

      await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate profile photo upload", async () => {
      mockReq.body = {
        file_name: "profilbild-max-mustermann.jpg",
        file_type: "image/jpeg",
        file_size: 150000,
        url: "https://s3.amazonaws.com/fahrschule/profiles/student-123.jpg",
        app_url: "https://app.fahrschule.de/profiles/student-123.jpg",
      };

      await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate theory exam certificate upload", async () => {
      mockReq.body = {
        file_name: "theorie-pr\u00fcfung-zeugnis.pdf",
        file_type: "application/pdf",
        file_size: 512000,
        url: "https://s3.amazonaws.com/fahrschule/certificates/theory-exam-123.pdf",
        file_hash: "sha256-abc123def456",
      };

      await createImageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate bulk document deletion for graduated student", async () => {
      mockReq.body = {
        ids: [101, 102, 103, 104, 105],
        urls: [
          "https://s3.amazonaws.com/fahrschule/temp/upload-1.jpg",
          "https://s3.amazonaws.com/fahrschule/temp/upload-2.jpg",
        ],
      };

      await deleteImageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate document update for archiving", async () => {
      mockReq.body = {
        archived_at: "2025-01-15T10:30:00Z",
      };

      await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });

    it("should validate soft delete for GDPR compliance", async () => {
      mockReq.body = {
        deleted_at: "2025-01-20T00:00:00Z",
      };

      await updateImageValidatorMiddleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
    });
  });
});
