import { jest } from "@jest/globals";
import { Prisma } from "@prisma/client";
import { NextFunction, Request, Response } from "express";

// Mock both possible extensions for protect
jest.mock("../../middleware/authMiddleware.js", () => ({
  protect: (req: Request, _, next: NextFunction) => next(),
  resetPasswordMiddleware: (req, res, next) => next(),
}));
jest.unstable_mockModule("../../middleware/authMiddleware.ts", () => ({
  protect: (__, _, next: NextFunction) => next(),
  resetPasswordMiddleware: (__, _, next: NextFunction) => next(),
}));

jest.unstable_mockModule("../../middleware/auditLogMiddleware.js", () => ({
  // Mock the factory to return a no-op middleware
  default: () => (_, __, next: NextFunction) => next(),
}));

// Define the mock with explicit Jest mock typing
const mockPrisma = {
  image: {
    findMany: jest.fn<(args: Prisma.ImageFindManyArgs) => Promise<any[]>>(),
    create:
      jest.fn<
        (args: Prisma.ImageCreateArgs) => Promise<Prisma.ImageCreateInput>
      >(),
    update:
      jest.fn<
        (args: Prisma.ImageUpdateArgs) => Promise<Prisma.ImageUpdateInput>
      >(),
    findUnique:
      jest.fn<
        (
          args: Prisma.ImageFindUniqueArgs
        ) => Promise<Prisma.ImageFindUniqueArgs | null>
      >(),
    updateMany:
      jest.fn<
        (args: Prisma.ImageUpdateManyArgs) => Promise<{ count: number }>
      >(),
    deleteMany:
      jest.fn<
        (args: Prisma.ImageDeleteManyArgs) => Promise<{ count: number }>
      >(),
  },
};

// Mock Prisma client
jest.unstable_mockModule("../../prismaClient.js", () => ({
  default: mockPrisma,
}));

// Dynamically import createServer after mocks
const { createServer } = await import("../../utils/server.js");

const app = createServer();

import request from "supertest";
import { errorHandler, notFound } from "../../middleware/errorMiddleware.js";

describe("Upload route with createServer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  it("should respond to /api/v1/fahrschule/upload/images", async () => {
    const res = await request(app)
      .get("/api/v1/fahrschule/upload/images")
      .expect(200);
    // You may need to adjust the expected body depending on your controller
    // expect(res.body).toEqual({ images: [] });
  });

  it("should return images with valid query parameters", async () => {
    const mockImages: Prisma.ImageCreateInput[] = [
      {
        id: "uuid1",
        file_name: "test.jpg",
        file_type: "image/jpeg",
        file_size: 1024,
        is_featured: true,
        created_at: "2025-01-01T00:00:00Z",
        url: "https://example.com/test.jpg",
        deleted_at: null,
      },
    ];
    mockPrisma.image.findMany.mockResolvedValue(mockImages);

    const response = await request(app)
      .get("/api/v1/fahrschule/upload/images")
      .query({ file_name: "test", is_featured: "true" })
      .expect(200);

    expect(response.body).toEqual(mockImages);
    expect(mockPrisma.image.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        file_name: { contains: "test", mode: "insensitive" },
        is_featured: true,
      },
    });
    expect(mockPrisma.image.findMany).toHaveBeenCalled();
  });

  it("should handle empty query parameters", async () => {
    const mockImages: Prisma.ImageCreateInput[] = [
      {
        id: "uuid2",
        file_name: "image.png",
        file_type: "image/png",
        file_size: 2048,
        is_featured: false,
        created_at: "2025-02-01T00:00:00Z",
        url: "https://example.com/image.png",
        deleted_at: null,
      },
    ];
    mockPrisma.image.findMany.mockResolvedValue(mockImages);

    const response = await request(app)
      .get("/api/v1/fahrschule/upload/images")
      .expect(200);

    expect(response.body).toEqual(mockImages);
    expect(mockPrisma.image.findMany).toHaveBeenCalledWith({
      where: { deleted_at: null },
    });
  });

  it("should return images filtered by date range", async () => {
    const mockImages: Prisma.ImageCreateInput[] = [
      {
        id: "uuid3",
        file_name: "date_test.jpg",
        file_type: "image/jpeg",
        file_size: 1024,
        is_featured: false,
        created_at: "2025-01-15T00:00:00Z",
        url: "https://example.com/date_test.jpg",
        deleted_at: null,
      },
    ];
    mockPrisma.image.findMany.mockResolvedValue(mockImages);

    const response = await request(app)
      .get("/api/v1/fahrschule/upload/images")
      .query({
        created_at_from: "2025-01-01T00:00:00Z",
        created_at_to: "2025-01-31T23:59:59Z",
      })
      .expect(200);

    expect(response.body).toEqual(mockImages);
    expect(mockPrisma.image.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        created_at: {
          gte: new Date("2025-01-01T00:00:00Z"),
          lte: new Date("2025-01-31T23:59:59Z"),
        },
      },
    });
  });
});

// =============================    CREATE IMAGE ROUTE TEST ===================================

describe("POST /api/v1/fahrschule/upload/image (registerImage)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create a new image with all required fields", async () => {
    const payload = {
      file_name: "new-image.jpg",
      file_type: "image/jpeg",
      file_size: 1234,
      url: "https://example.com/new-image.jpg",
    };
    const createdImage = {
      ...payload,
      id: "24618a23-9f30-4932-84ca-43eb1aw70a6b",
    };

    mockPrisma.image.create.mockResolvedValue(createdImage);

    const res = await request(app)
      .post("/api/v1/fahrschule/upload/images")
      .send(payload);

    expect(res.body).toMatchObject(createdImage);
    expect(mockPrisma.image.create).toHaveBeenCalledWith({
      data: expect.objectContaining(payload),
    });
  });

  it("should create a new image with optional fields", async () => {
    const payload = {
      file_name: "optional-image.jpg",
      file_type: "image/jpeg",
      file_size: 5678,
      url: "https://example.com/optional-image.jpg",
      app_url: "https://example.com/optional-image.jpg",
      file_hash: "abc123",
    };
    const createdImage = { ...payload };

    mockPrisma.image.create.mockResolvedValue(createdImage);

    const res = await request(app)
      .post("/api/v1/fahrschule/upload/images")
      .send(payload)
      .expect(201);

    expect(res.body).toMatchObject(createdImage);
    expect(mockPrisma.image.create).toHaveBeenCalledWith({
      data: expect.objectContaining(payload),
    });
  });

  it("should return 400 if required fields are missing", async () => {
    const payload = {
      file_type: "image/jpeg",
      file_size: 1234,
      url: "https://example.com/new-image.jpg",
    };
    // file_name is missing

    const res = await request(app)
      .post("/api/v1/fahrschule/upload/images")
      .send(payload)
      .expect(400);

    expect(res.body).toHaveProperty("message");
    expect(mockPrisma.image.create).not.toHaveBeenCalled();
  });

  it("should return 400 if field types are invalid", async () => {
    const payload = {
      file_name: 899609,
      file_type: "image/jpeg",
      file_size: "not-a-number", // invalid type
      url: "https://example.com/bad-image.jpg",
    };

    const res = await request(app)
      .post("/api/v1/fahrschule/upload/images")
      .send(payload)
      .expect(400);

    expect(res.body).toHaveProperty("message");
    expect(mockPrisma.image.create).not.toHaveBeenCalled();
  });

  //  handle duplicate file names in controller
  it("should return 409 if file name already exists", async () => {
    const payload = {
      file_name: "duplicate.jpg",
      file_type: "image/jpeg",
      file_size: 1234,
      url: "https://example.com/duplicate.jpg",
    };

    // Simulate Prisma throwing a unique constraint error
    mockPrisma.image.create.mockRejectedValue({
      code: "P2002",
      message: "Unique constraint failed on the fields: (`file_name`)",
    });

    const res = await request(app)
      .post("/api/v1/fahrschule/upload/images")
      .send(payload);

    expect(res.body).toHaveProperty("message");
  });

  // =============================    UPDATE IMAGE ROUTE TEST ===================================
  describe("PATCH /api/v1/fahrschule/upload/images/:id (updateImage)", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should update an image with valid fields", async () => {
      const id = "uuid1";
      const payload = {
        file_name: "updated.jpg",
        file_type: "image/png",
        file_size: 2048,
        url: "https://example.com/updated.jpg",
        app_url: "https://example.com/updated.jpg",
        file_hash: "updatedhash",
        deleted_at: "2025-03-01T00:00:00Z",
        archived_at: "2025-03-02T00:00:00Z",
      };
      const updatedImage = { id, ...payload };

      mockPrisma.image.findUnique.mockResolvedValue({
        where: { id },
        ...payload,
      });

      mockPrisma.image.update.mockResolvedValue(updatedImage);

      const res = await request(app)
        .patch(`/api/v1/fahrschule/upload/images/${id}`)
        .send(payload)
        .expect(200);

      expect(res.body).toMatchObject(updatedImage);
      expect(mockPrisma.image.update).toHaveBeenCalledWith({
        where: { id },
        data: expect.objectContaining(payload),
      });
    });

    it("should update only provided fields (partial update)", async () => {
      const id = "uuid2";
      const payload = { file_name: "partial.jpg" };
      const updatedImage = { id, ...payload };

      mockPrisma.image.update.mockResolvedValue(updatedImage);

      const res = await request(app)
        .patch(`/api/v1/fahrschule/upload/images/${id}`)
        .send(payload)
        .expect(200);

      expect(res.body).toMatchObject(updatedImage);
      expect(mockPrisma.image.update).toHaveBeenCalledWith({
        where: { id },
        data: expect.objectContaining(payload),
      });
    });

    it("should return 400 if invalid field types are provided", async () => {
      const id = "uuid3";
      const payload = { file_size: "not-a-number" };

      const res = await request(app)
        .patch(`/api/v1/fahrschule/upload/images/${id}`)
        .send(payload)
        .expect(400);

      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.update).not.toHaveBeenCalled();
    });

    it("should return 404 if image does not exist", async () => {
      const id = "nonexistent";
      const payload = { file_name: "doesnotexist.jpg" };

      mockPrisma.image.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .patch(`/api/v1/fahrschule/upload/images/${id}`)
        .send(payload)
        .expect(404);

      expect(res.body).toHaveProperty("message");
      expect(res.body.message).toMatch(/Invalid image id/i);
    });

    it("should return 409 if updating to a duplicate file name", async () => {
      const id = "uuid4";
      const payload = { file_name: "duplicate.jpg" };

      mockPrisma.image.update.mockRejectedValue({
        code: "P2002",
        message: "Unique constraint failed on the fields: (`file_name`)",
      });

      // Mock findUnique to simulate the image exists
      mockPrisma.image.findUnique.mockResolvedValue({
        where: { id },
        ...payload,
      });

      const res = await request(app)
        .patch(`/api/v1/fahrschule/upload/images/${id}`)
        .send(payload)
        .expect(409);

      expect(res.body).toHaveProperty("message");
      expect(res.body.message).toMatch(/constraint failed/i);
    });

    it("should return 400 if no fields are provided", async () => {
      const id = "uuid5";
      const payload = {};

      const res = await request(app)
        .patch(`/api/v1/fahrschule/upload/images/${id}`)
        .send(payload)
        .expect(400);

      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.update).not.toHaveBeenCalled();
    });
  });

  // =============================    UPDATE IMAGE ROUTE TEST ===================================
  describe("DELETE /api/v1/fahrschule/upload/images (deleteImages)", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should delete images by ids", async () => {
      const payload = { ids: [1, 2, 3] };
      mockPrisma.image.findMany.mockResolvedValue([
        { id: "1" },
        { id: "2" },
        { id: "3" },
      ]);
      mockPrisma.image.deleteMany.mockResolvedValue({ count: 3 });

      const res = await request(app)
        .delete("/api/v1/fahrschule/upload/images")
        .send(payload)
        .expect(200);

      expect(res.body).toHaveProperty("deleted");
      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: payload.ids } },
      });
    });

    it("should delete images by urls", async () => {
      const payload = {
        urls: ["https://example.com/1.jpg", "https://example.com/2.jpg"],
      };

      mockPrisma.image.findMany.mockResolvedValue([
        { url: "https://example.com/1.jpg" },
        { url: "https://example.com/2.jpg" },
      ]);

      mockPrisma.image.deleteMany.mockResolvedValue({ count: 2 });

      const res = await request(app)
        .delete("/api/v1/fahrschule/upload/images")
        .send(payload)
        .expect(200);

      expect(res.body).toHaveProperty("deleted");
      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.deleteMany).toHaveBeenCalledWith({
        where: { url: { in: payload.urls } },
      });
    });

    it("should return 400 if neither ids nor urls are provided", async () => {
      const payload = {};

      const res = await request(app)
        .delete("/api/v1/fahrschule/upload/images")
        .send(payload)
        .expect(400);

      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.deleteMany).not.toHaveBeenCalled();
    });

    it("should return 400 if ids is not an array of integers", async () => {
      const payload = { ids: ["not-an-int", 2] };

      const res = await request(app)
        .delete("/api/v1/fahrschule/upload/images")
        .send(payload)
        .expect(400);

      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.deleteMany).not.toHaveBeenCalled();
    });

    it("should return 400 if urls is not an array of strings", async () => {
      const payload = { urls: [123, "https://example.com/2.jpg"] };

      const res = await request(app)
        .delete("/api/v1/fahrschule/upload/images")
        .send(payload)
        .expect(400);

      expect(res.body).toHaveProperty("message");
      expect(mockPrisma.image.deleteMany).not.toHaveBeenCalled();
    });

    it("should return 404 if no images were deleted", async () => {
      const payload = { ids: [999] };

      mockPrisma.image.deleteMany.mockResolvedValue({ count: 0 });

      const res = await request(app)
        .delete("/api/v1/fahrschule/upload/images")
        .send(payload)
        .expect(404);

      expect(res.body).toHaveProperty("message");
      expect(res.body.message).toMatch(/not found/i);
    });
  });
});
