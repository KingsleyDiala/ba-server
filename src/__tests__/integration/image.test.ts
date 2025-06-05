import { jest } from "@jest/globals";
import { Prisma } from "@prisma/client";

// Mock both possible extensions for protect
await jest.unstable_mockModule("../../middleware/authMiddleware.js", () => ({
  protect: (req, res, next) => next(),
  resetPasswordMiddleware: (req, res, next) => next(),
}));
await jest.unstable_mockModule("../../middleware/authMiddleware.ts", () => ({
  protect: (req, res, next) => next(),
  resetPasswordMiddleware: (req, res, next) => next(),
}));

// Define the mock with explicit Jest mock typing
const mockPrisma = {
  image: {
    findMany:
      jest.fn<
        (args: Prisma.ImageFindManyArgs) => Promise<Prisma.ImageCreateInput[]>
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
