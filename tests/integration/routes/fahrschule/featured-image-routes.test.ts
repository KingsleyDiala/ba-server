/**
 * Featured Image Routes Integration Tests
 *
 * Tests the featured image API endpoints for:
 * - CRUD operations on featured images
 * - Permission-based access control
 * - Image validation and management
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import request from "supertest";
import express from "express";

// Mock express-rate-limit
jest.unstable_mockModule("express-rate-limit", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn: any) => fn),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock featured image controllers
const mockCreateFeaturedImage = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGetFeaturedImage = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockListFeaturedImages = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockUpdateFeaturedImage = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDeleteFeaturedImage = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/featured-image-controller.js", () => ({
  __esModule: true,
  createFeaturedImageController: mockCreateFeaturedImage,
  getFeaturedImageController: mockGetFeaturedImage,
  listFeaturedImagesController: mockListFeaturedImages,
  updateFeaturedImageController: mockUpdateFeaturedImage,
  deleteFeaturedImageController: mockDeleteFeaturedImage,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/featured-image-validation-middleware.js",
  () => ({
    __esModule: true,
    validateCreateFeaturedImage: (req: any, res: any, next: any) => next(),
    validateFeaturedImageIdParam: (req: any, res: any, next: any) => next(),
    validateUpdateFeaturedImage: (req: any, res: any, next: any) => next(),
  })
);

// Control flags for middleware behavior
let shouldAuthenticate = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "USER",
    entity_id: "user-123",
    permissions: ["MANAGE_FAHRSCHULE"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Featured Image Routes Integration Tests", () => {
  let app: express.Express;
  let featuredImageRouter: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/featured-image-routes.js");
    featuredImageRouter = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/featured-images", featuredImageRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated GET list requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/featured-images").expect(401);
    });

    it("should return 401 for unauthenticated GET single requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/featured-images/img-123").expect(401);
    });

    it("should return 401 for unauthenticated POST requests", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/featured-images").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH requests", async () => {
      shouldAuthenticate = false;

      await request(app).patch("/api/v1/fahrschule/featured-images/img-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE requests", async () => {
      shouldAuthenticate = false;

      await request(app).delete("/api/v1/fahrschule/featured-images/img-123").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockListFeaturedImages.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/featured-images").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /featured-images", () => {
    it("should list all featured images", async () => {
      const mockData = [
        { id: "img-1", name: "Hero Image", url: "https://s3.example.com/hero.jpg", is_active: true },
        { id: "img-2", name: "Banner", url: "https://s3.example.com/banner.jpg", is_active: false },
      ];
      mockListFeaturedImages.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/featured-images").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockListFeaturedImages).toHaveBeenCalled();
    });

    it("should return empty array when no featured images exist", async () => {
      mockListFeaturedImages.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/featured-images").expect(200);

      expect(response.body.data).toEqual([]);
    });

    it("should support filtering by active status", async () => {
      mockListFeaturedImages.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/featured-images?is_active=true")
        .expect(200);

      expect(response.body.query.is_active).toBe("true");
    });
  });

  describe("GET /featured-images/:id", () => {
    it("should get a specific featured image by ID", async () => {
      const mockData = {
        id: "img-123",
        name: "Hero Image",
        url: "https://s3.example.com/hero.jpg",
        alt_text: "Hero banner for driving school",
        is_active: true,
        position: 1,
      };
      mockGetFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/featured-images/img-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("img-123");
      expect(mockGetFeaturedImage).toHaveBeenCalled();
    });

    it("should return 404 for non-existent featured image", async () => {
      mockGetFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Featured image not found" });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/featured-images/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /featured-images", () => {
    it("should create a new featured image", async () => {
      const createData = {
        name: "New Hero Image",
        file_id: "file-123",
        alt_text: "Welcome to our driving school",
        is_active: true,
        position: 1,
      };

      mockCreateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "img-new", url: "https://s3.example.com/new-hero.jpg", ...createData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/featured-images")
        .send(createData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("New Hero Image");
      expect(mockCreateFeaturedImage).toHaveBeenCalled();
    });

    it("should create featured image with link", async () => {
      const createData = {
        name: "Promotion Banner",
        file_id: "file-456",
        link_url: "https://fahrschule.de/angebote",
        link_target: "_blank",
        is_active: true,
      };

      mockCreateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, data: { id: "img-new", ...createData } });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/featured-images")
        .send(createData)
        .expect(201);

      expect(response.body.data.link_url).toBe("https://fahrschule.de/angebote");
      expect(response.body.data.link_target).toBe("_blank");
    });

    it("should handle duplicate name error", async () => {
      mockCreateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(409).json({
          success: false,
          message: "Featured image with this name already exists",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/featured-images")
        .send({ name: "Existing Image", file_id: "file-123" })
        .expect(409);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /featured-images/:id", () => {
    it("should update an existing featured image", async () => {
      const updateData = { name: "Updated Hero Image", alt_text: "Updated description" };

      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "img-123", ...updateData },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/img-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Hero Image");
      expect(mockUpdateFeaturedImage).toHaveBeenCalled();
    });

    it("should update featured image active status", async () => {
      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "img-123", is_active: false },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/img-123")
        .send({ is_active: false })
        .expect(200);

      expect(response.body.data.is_active).toBe(false);
    });

    it("should update featured image position", async () => {
      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "img-123", position: 3 },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/img-123")
        .send({ position: 3 })
        .expect(200);

      expect(response.body.data.position).toBe(3);
    });

    it("should return 404 for non-existent featured image", async () => {
      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Featured image not found" });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/non-existent")
        .send({ name: "Updated" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /featured-images/:id", () => {
    it("should delete a featured image", async () => {
      mockDeleteFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Featured image deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/featured-images/img-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteFeaturedImage).toHaveBeenCalled();
    });

    it("should return 404 for non-existent featured image", async () => {
      mockDeleteFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "Featured image not found" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/featured-images/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass featured image ID correctly to GET controller", async () => {
      mockGetFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/featured-images/test-img-id")
        .expect(200);

      expect(response.body.params.id).toBe("test-img-id");
    });

    it("should pass featured image ID correctly to PATCH controller", async () => {
      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/my-img-id")
        .send({ name: "Updated" })
        .expect(200);

      expect(response.body.params.id).toBe("my-img-id");
    });

    it("should pass featured image ID correctly to DELETE controller", async () => {
      mockDeleteFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/featured-images/delete-img-id")
        .expect(200);

      expect(response.body.params.id).toBe("delete-img-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockListFeaturedImages.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/featured-images").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/featured-images").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Featured Image Properties", () => {
    it("should handle image with all properties", async () => {
      const fullImageData = {
        name: "Full Featured Image",
        file_id: "file-123",
        alt_text: "Complete description",
        is_active: true,
        position: 1,
        link_url: "https://example.com",
        link_target: "_self",
        start_date: "2024-02-01",
        end_date: "2024-02-28",
      };

      mockCreateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "img-new", url: "https://s3.example.com/image.jpg", ...fullImageData },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/featured-images")
        .send(fullImageData)
        .expect(201);

      expect(response.body.data.start_date).toBe("2024-02-01");
      expect(response.body.data.end_date).toBe("2024-02-28");
    });

    it("should handle image position ordering", async () => {
      mockListFeaturedImages.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "img-1", position: 1 },
            { id: "img-2", position: 2 },
            { id: "img-3", position: 3 },
          ],
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/featured-images").expect(200);

      expect(response.body.data[0].position).toBe(1);
      expect(response.body.data[2].position).toBe(3);
    });
  });

  describe("Image Activation/Deactivation", () => {
    it("should activate a featured image", async () => {
      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "img-123", is_active: true },
          message: "Featured image activated",
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/img-123")
        .send({ is_active: true })
        .expect(200);

      expect(response.body.data.is_active).toBe(true);
    });

    it("should deactivate a featured image", async () => {
      mockUpdateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "img-123", is_active: false },
          message: "Featured image deactivated",
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/featured-images/img-123")
        .send({ is_active: false })
        .expect(200);

      expect(response.body.data.is_active).toBe(false);
    });
  });

  describe("Link Target Options", () => {
    it("should handle _self link target", async () => {
      mockCreateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "img-new", link_target: "_self" },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/featured-images")
        .send({ name: "Image", file_id: "f-1", link_url: "http://example.com", link_target: "_self" })
        .expect(201);

      expect(response.body.data.link_target).toBe("_self");
    });

    it("should handle _blank link target", async () => {
      mockCreateFeaturedImage.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "img-new", link_target: "_blank" },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/featured-images")
        .send({ name: "Image", file_id: "f-1", link_url: "http://example.com", link_target: "_blank" })
        .expect(201);

      expect(response.body.data.link_target).toBe("_blank");
    });
  });
});
