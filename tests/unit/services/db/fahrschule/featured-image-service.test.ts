/**
 * Featured Image Service Unit Tests
 *
 * Tests CRUD operations for featured images:
 * - createFeaturedImageService - Create a new featured image
 * - getFeaturedImageService - Get a featured image by ID
 * - listFeaturedImagesService - List all featured images
 * - updateFeaturedImageService - Update a featured image
 * - deleteFeaturedImageService - Delete a featured image
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  featuredImage: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  serviceMessages: {
    validation: {
      fieldsRequired: (fields: string) => `Field(s) required: ${fields}`,
    },
  },
}));

// Mock app error
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

describe("FeaturedImageService", () => {
  let featuredImageService: typeof import("../../../../../src/services/db/fahrschule/featured-image-service.js");

  const mockFeaturedImage = {
    id: "featured-image-1",
    file_id: "file-1",
    created_at: new Date(),
    updated_at: new Date(),
    file: {
      id: "file-1",
      bucket: "mock-bucket",
      file_name: "image.jpg",
      original_name: "original-image.jpg",
      size: 1024,
      type: "image/jpeg",
      url: "https://example.com/image.jpg",
    },
  };

  beforeAll(async () => {
    featuredImageService = await import(
      "../../../../../src/services/db/fahrschule/featured-image-service.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // createFeaturedImageService Tests
  // ===========================================================================
  describe("createFeaturedImageService", () => {
    it("should create a featured image successfully", async () => {
      mockPrisma.featuredImage.create.mockResolvedValue(mockFeaturedImage);

      const result = await featuredImageService.createFeaturedImageService({
        file_id: "file-1",
      });

      expect(result).toEqual(mockFeaturedImage);
      expect(mockPrisma.featuredImage.create).toHaveBeenCalledWith({
        data: { file_id: "file-1" },
      });
    });

    it("should throw BadRequestError when file_id is not provided", async () => {
      await expect(
        featuredImageService.createFeaturedImageService({ file_id: "" })
      ).rejects.toThrow(/required/i);
    });

    it("should throw BadRequestError when file_id is undefined", async () => {
      await expect(
        featuredImageService.createFeaturedImageService({ file_id: undefined as any })
      ).rejects.toThrow(/required/i);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        featuredImage: {
          create: jest.fn().mockResolvedValue(mockFeaturedImage),
        },
      };

      await featuredImageService.createFeaturedImageService(
        { file_id: "file-1" },
        mockTx as any
      );

      expect(mockTx.featuredImage.create).toHaveBeenCalled();
      expect(mockPrisma.featuredImage.create).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // getFeaturedImageService Tests
  // ===========================================================================
  describe("getFeaturedImageService", () => {
    it("should return a featured image by ID", async () => {
      mockPrisma.featuredImage.findUnique.mockResolvedValue(mockFeaturedImage);

      const result = await featuredImageService.getFeaturedImageService("featured-image-1");

      expect(result).toEqual(mockFeaturedImage);
      expect(mockPrisma.featuredImage.findUnique).toHaveBeenCalledWith({
        where: { id: "featured-image-1" },
        include: { file: true },
      });
    });

    it("should return null when featured image does not exist", async () => {
      mockPrisma.featuredImage.findUnique.mockResolvedValue(null);

      const result = await featuredImageService.getFeaturedImageService("non-existent");

      expect(result).toBeNull();
    });

    it("should include related file data", async () => {
      mockPrisma.featuredImage.findUnique.mockResolvedValue(mockFeaturedImage);

      await featuredImageService.getFeaturedImageService("featured-image-1");

      expect(mockPrisma.featuredImage.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          include: { file: true },
        })
      );
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        featuredImage: {
          findUnique: jest.fn().mockResolvedValue(mockFeaturedImage),
        },
      };

      await featuredImageService.getFeaturedImageService("featured-image-1", mockTx as any);

      expect(mockTx.featuredImage.findUnique).toHaveBeenCalled();
      expect(mockPrisma.featuredImage.findUnique).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // listFeaturedImagesService Tests
  // ===========================================================================
  describe("listFeaturedImagesService", () => {
    it("should return all featured images", async () => {
      const mockImages = [
        mockFeaturedImage,
        { ...mockFeaturedImage, id: "featured-image-2", file_id: "file-2" },
      ];
      mockPrisma.featuredImage.findMany.mockResolvedValue(mockImages);

      const result = await featuredImageService.listFeaturedImagesService();

      expect(result).toHaveLength(2);
      expect(mockPrisma.featuredImage.findMany).toHaveBeenCalledWith({
        include: { file: true },
      });
    });

    it("should return empty array when no featured images exist", async () => {
      mockPrisma.featuredImage.findMany.mockResolvedValue([]);

      const result = await featuredImageService.listFeaturedImagesService();

      expect(result).toEqual([]);
    });

    it("should include related file data for all images", async () => {
      mockPrisma.featuredImage.findMany.mockResolvedValue([mockFeaturedImage]);

      await featuredImageService.listFeaturedImagesService();

      expect(mockPrisma.featuredImage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: { file: true },
        })
      );
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        featuredImage: {
          findMany: jest.fn().mockResolvedValue([mockFeaturedImage]),
        },
      };

      await featuredImageService.listFeaturedImagesService(mockTx as any);

      expect(mockTx.featuredImage.findMany).toHaveBeenCalled();
      expect(mockPrisma.featuredImage.findMany).not.toHaveBeenCalled();
    });
  });

  // ===========================================================================
  // updateFeaturedImageService Tests
  // ===========================================================================
  describe("updateFeaturedImageService", () => {
    it("should update a featured image successfully", async () => {
      const updatedImage = { ...mockFeaturedImage, file_id: "file-2" };
      mockPrisma.featuredImage.update.mockResolvedValue(updatedImage);

      const result = await featuredImageService.updateFeaturedImageService(
        "featured-image-1",
        "file-2"
      );

      expect(result.file_id).toBe("file-2");
      expect(mockPrisma.featuredImage.update).toHaveBeenCalledWith({
        where: { id: "featured-image-1" },
        data: { file_id: "file-2" },
      });
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        featuredImage: {
          update: jest.fn().mockResolvedValue(mockFeaturedImage),
        },
      };

      await featuredImageService.updateFeaturedImageService(
        "featured-image-1",
        "file-2",
        mockTx as any
      );

      expect(mockTx.featuredImage.update).toHaveBeenCalled();
      expect(mockPrisma.featuredImage.update).not.toHaveBeenCalled();
    });

    it("should throw error when featured image does not exist", async () => {
      mockPrisma.featuredImage.update.mockRejectedValue(
        new Error("Record to update not found")
      );

      await expect(
        featuredImageService.updateFeaturedImageService("non-existent", "file-2")
      ).rejects.toThrow(/not found/i);
    });
  });

  // ===========================================================================
  // deleteFeaturedImageService Tests
  // ===========================================================================
  describe("deleteFeaturedImageService", () => {
    it("should delete a featured image successfully", async () => {
      mockPrisma.featuredImage.delete.mockResolvedValue(mockFeaturedImage);

      const result = await featuredImageService.deleteFeaturedImageService("featured-image-1");

      expect(result).toEqual(mockFeaturedImage);
      expect(mockPrisma.featuredImage.delete).toHaveBeenCalledWith({
        where: { id: "featured-image-1" },
      });
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        featuredImage: {
          delete: jest.fn().mockResolvedValue(mockFeaturedImage),
        },
      };

      await featuredImageService.deleteFeaturedImageService("featured-image-1", mockTx as any);

      expect(mockTx.featuredImage.delete).toHaveBeenCalled();
      expect(mockPrisma.featuredImage.delete).not.toHaveBeenCalled();
    });

    it("should throw error when featured image does not exist", async () => {
      mockPrisma.featuredImage.delete.mockRejectedValue(
        new Error("Record to delete not found")
      );

      await expect(
        featuredImageService.deleteFeaturedImageService("non-existent")
      ).rejects.toThrow(/not found/i);
    });
  });

  // ===========================================================================
  // Integration Scenarios
  // ===========================================================================
  describe("Integration Scenarios", () => {
    it("should create and then update a featured image", async () => {
      mockPrisma.featuredImage.create.mockResolvedValue(mockFeaturedImage);

      const created = await featuredImageService.createFeaturedImageService({
        file_id: "file-1",
      });

      expect(created.id).toBeDefined();

      const updatedImage = { ...mockFeaturedImage, file_id: "file-2" };
      mockPrisma.featuredImage.update.mockResolvedValue(updatedImage);

      const updated = await featuredImageService.updateFeaturedImageService(
        created.id,
        "file-2"
      );

      expect(updated.file_id).toBe("file-2");
    });

    it("should create and then delete a featured image", async () => {
      mockPrisma.featuredImage.create.mockResolvedValue(mockFeaturedImage);

      const created = await featuredImageService.createFeaturedImageService({
        file_id: "file-1",
      });

      mockPrisma.featuredImage.delete.mockResolvedValue(created);

      const deleted = await featuredImageService.deleteFeaturedImageService(created.id);

      expect(deleted.id).toBe(created.id);
    });
  });
});
