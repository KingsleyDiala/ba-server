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

// Mock the featured image service
jest.unstable_mockModule("../../../../src/services/db/fahrschule/featured-image-service.js", () => ({
  __esModule: true,
  createFeaturedImageService: jest.fn() as jest.Mock<any>,
  getFeaturedImageService: jest.fn() as jest.Mock<any>,
  listFeaturedImagesService: jest.fn() as jest.Mock<any>,
  updateFeaturedImageService: jest.fn() as jest.Mock<any>,
  deleteFeaturedImageService: jest.fn() as jest.Mock<any>,
}));

// Mock NotFoundError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Helper to create mock request/response
function createMockReqRes(
  overrides: {
    params?: Record<string, string>;
    body?: Record<string, any>;
  } = {}
) {
  const req = {
    params: overrides.params || {},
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
// Featured Image Controller Tests
// ============================================================================

describe("Featured Image Controller", () => {
  let featuredImageService: any;
  let controller: any;

  const mockFeaturedImage = {
    id: "featured-1",
    file_id: "file-1",
    file: {
      id: "file-1",
      file_name: "hero-image.jpg",
      original_name: "hero.jpg",
      type: "image/jpeg",
    },
    created_at: new Date("2025-01-15T10:00:00Z"),
    updated_at: new Date("2025-01-15T10:00:00Z"),
  };

  const mockFeaturedImage2 = {
    id: "featured-2",
    file_id: "file-2",
    file: {
      id: "file-2",
      file_name: "banner-image.jpg",
      original_name: "banner.jpg",
      type: "image/jpeg",
    },
    created_at: new Date("2025-01-15T11:00:00Z"),
    updated_at: new Date("2025-01-15T11:00:00Z"),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    featuredImageService = await import(
      "../../../../src/services/db/fahrschule/featured-image-service.js"
    );
    controller = await import(
      "../../../../src/controllers/fahrschule/featured-image-controller.js"
    );
  });

  // ==========================================================================
  // POST /featured-images
  // ==========================================================================

  describe("createFeaturedImageController", () => {
    it("should create featured image and return 201", async () => {
      const { req, res, next } = createMockReqRes({
        body: { file_id: "file-1" },
      });

      (featuredImageService.createFeaturedImageService as jest.Mock).mockResolvedValue(
        mockFeaturedImage
      );

      await controller.createFeaturedImageController(req, res, next);

      expect(featuredImageService.createFeaturedImageService).toHaveBeenCalledWith({
        file_id: "file-1",
      });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockFeaturedImage,
        message: "Featured image created successfully",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        body: { file_id: "non-existent" },
      });
      const error = new Error("File not found");

      (featuredImageService.createFeaturedImageService as jest.Mock).mockRejectedValue(error);

      await controller.createFeaturedImageController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /featured-images/:id
  // ==========================================================================

  describe("getFeaturedImageController", () => {
    it("should return featured image with 200 status", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "featured-1" },
      });

      (featuredImageService.getFeaturedImageService as jest.Mock).mockResolvedValue(
        mockFeaturedImage
      );

      await controller.getFeaturedImageController(req, res, next);

      expect(featuredImageService.getFeaturedImageService).toHaveBeenCalledWith("featured-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockFeaturedImage,
        message: "Featured image retrieved successfully",
      });
    });

    it("should call next with NotFoundError when image not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });

      (featuredImageService.getFeaturedImageService as jest.Mock).mockResolvedValue(null);

      await controller.getFeaturedImageController(req, res, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "featured-1" },
      });
      const error = new Error("Database error");

      (featuredImageService.getFeaturedImageService as jest.Mock).mockRejectedValue(error);

      await controller.getFeaturedImageController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // GET /featured-images
  // ==========================================================================

  describe("listFeaturedImagesController", () => {
    it("should return all featured images with 200 status", async () => {
      const { req, res, next } = createMockReqRes();
      const mockImages = [mockFeaturedImage, mockFeaturedImage2];

      (featuredImageService.listFeaturedImagesService as jest.Mock).mockResolvedValue(mockImages);

      await controller.listFeaturedImagesController(req, res, next);

      expect(featuredImageService.listFeaturedImagesService).toHaveBeenCalledTimes(1);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockImages,
        message: "Featured images retrieved successfully",
      });
    });

    it("should return empty array when no featured images exist", async () => {
      const { req, res, next } = createMockReqRes();

      (featuredImageService.listFeaturedImagesService as jest.Mock).mockResolvedValue([]);

      await controller.listFeaturedImagesController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: [],
        message: "Featured images retrieved successfully",
      });
    });

    it("should call next with error when service throws", async () => {
      const { req, res, next } = createMockReqRes();
      const error = new Error("Database error");

      (featuredImageService.listFeaturedImagesService as jest.Mock).mockRejectedValue(error);

      await controller.listFeaturedImagesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // PATCH /featured-images/:id
  // ==========================================================================

  describe("updateFeaturedImageController", () => {
    it("should update featured image and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "featured-1" },
        body: { file_id: "file-3" },
      });
      const updatedImage = { ...mockFeaturedImage, file_id: "file-3" };

      (featuredImageService.updateFeaturedImageService as jest.Mock).mockResolvedValue(
        updatedImage
      );

      await controller.updateFeaturedImageController(req, res, next);

      expect(featuredImageService.updateFeaturedImageService).toHaveBeenCalledWith(
        "featured-1",
        "file-3"
      );
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: updatedImage,
        message: "Featured image updated successfully",
      });
    });

    it("should call next with error when image not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
        body: { file_id: "file-3" },
      });
      const error = new Error("Featured image not found");

      (featuredImageService.updateFeaturedImageService as jest.Mock).mockRejectedValue(error);

      await controller.updateFeaturedImageController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // ==========================================================================
  // DELETE /featured-images/:id
  // ==========================================================================

  describe("deleteFeaturedImageController", () => {
    it("should delete featured image and return 200", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "featured-1" },
      });

      (featuredImageService.deleteFeaturedImageService as jest.Mock).mockResolvedValue(undefined);

      await controller.deleteFeaturedImageController(req, res, next);

      expect(featuredImageService.deleteFeaturedImageService).toHaveBeenCalledWith("featured-1");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: null,
        message: "Featured image deleted successfully",
      });
    });

    it("should call next with error when image not found", async () => {
      const { req, res, next } = createMockReqRes({
        params: { id: "non-existent" },
      });
      const error = new Error("Featured image not found");

      (featuredImageService.deleteFeaturedImageService as jest.Mock).mockRejectedValue(error);

      await controller.deleteFeaturedImageController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
