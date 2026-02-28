/**
 * Files Routes Integration Tests
 *
 * Tests the file management API endpoints for:
 * - File upload, update, and delete operations
 * - File listing and retrieval
 * - Signed URL generation for private files
 * - File download with proper headers
 * - File analytics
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

// Mock express-fileupload
jest.unstable_mockModule("express-fileupload", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock audit log middleware
jest.unstable_mockModule("../../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock file controllers
const mockUploadFile = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateFile = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetFile = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockListFiles = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockDeleteFile = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDownloadFile = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetSignedFileUrl = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/files-controller.js", () => ({
  __esModule: true,
  uploadFileController: mockUploadFile,
  updateFileController: mockUpdateFile,
  getFileController: mockGetFile,
  listFilesController: mockListFiles,
  deleteFileController: mockDeleteFile,
  downloadFileController: mockDownloadFile,
  getSignedFileUrlController: mockGetSignedFileUrl,
}));

// Mock file analytics controller
const mockGetFileAnalytics = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../../src/controllers/fahrschule/file-analytics-controller.js", () => ({
  __esModule: true,
  getFileAnalyticsController: mockGetFileAnalytics,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/file-upload-validation-middleware.js",
  () => ({
    __esModule: true,
    validateUpdateFile: (req: any, res: any, next: any) => next(),
    validateUploadFile: (req: any, res: any, next: any) => next(),
    validateDeleteFiles: (req: any, res: any, next: any) => next(),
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
    permissions: ["MANAGE_FAHRSCHULE", "READ_FAHRSCHULE"],
  };
  next();
});

jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

describe("Files Routes Integration Tests", () => {
  let app: express.Express;
  let fileUploadRouter: any;

  beforeAll(async () => {
    // Import route after mocks are set up
    const routeModule = await import("../../../../src/routes/fahrschule/files-routes.js");
    fileUploadRouter = routeModule.default;

    // Set up Express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/files", fileUploadRouter);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated GET list requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/files").expect(401);
    });

    it("should return 401 for unauthenticated POST upload requests", async () => {
      shouldAuthenticate = false;

      await request(app).post("/api/v1/fahrschule/files/upload").send({}).expect(401);
    });

    it("should return 401 for unauthenticated PATCH update requests", async () => {
      shouldAuthenticate = false;

      await request(app).patch("/api/v1/fahrschule/files/upload/file-123").send({}).expect(401);
    });

    it("should return 401 for unauthenticated DELETE requests", async () => {
      shouldAuthenticate = false;

      await request(app).delete("/api/v1/fahrschule/files/file-123").expect(401);
    });

    it("should return 401 for unauthenticated analytics requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/files/analytics").expect(401);
    });

    it("should return 401 for unauthenticated signed-url requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/files/signed-url/file-123").expect(401);
    });

    it("should return 401 for unauthenticated download requests", async () => {
      shouldAuthenticate = false;

      await request(app).get("/api/v1/fahrschule/files/download/file-123").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/files").expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe("GET /files", () => {
    it("should list all files", async () => {
      const mockData = [
        { id: "file-1", name: "document.pdf", type: "application/pdf", size: 1024 },
        { id: "file-2", name: "image.jpg", type: "image/jpeg", size: 2048 },
      ];
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/files").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(mockListFiles).toHaveBeenCalled();
    });

    it("should return empty array when no files exist", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });

      const response = await request(app).get("/api/v1/fahrschule/files").expect(200);

      expect(response.body.data).toEqual([]);
    });

    it("should support filtering by file type", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files?type=image/jpeg")
        .expect(200);

      expect(response.body.query.type).toBe("image/jpeg");
    });

    it("should support filtering by entity", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], query: req.query });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files?entity_type=Student&entity_id=student-123")
        .expect(200);

      expect(response.body.query.entity_type).toBe("Student");
      expect(response.body.query.entity_id).toBe("student-123");
    });
  });

  describe("GET /files/:fileId", () => {
    it("should get a specific file by ID", async () => {
      const mockData = {
        id: "file-123",
        name: "document.pdf",
        type: "application/pdf",
        size: 1024,
        url: "https://s3.example.com/files/document.pdf",
      };
      mockGetFile.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: mockData });
      });

      const response = await request(app).get("/api/v1/fahrschule/files/file-123").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("file-123");
      expect(mockGetFile).toHaveBeenCalled();
    });

    it("should return 404 for non-existent file", async () => {
      mockGetFile.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "File not found" });
      });

      const response = await request(app).get("/api/v1/fahrschule/files/non-existent").expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("POST /files/upload", () => {
    it("should upload a new file", async () => {
      mockUploadFile.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: {
            id: "file-new",
            name: "uploaded-file.pdf",
            type: "application/pdf",
            size: 1024,
            url: "https://s3.example.com/files/uploaded-file.pdf",
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/files/upload")
        .send({})
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("uploaded-file.pdf");
      expect(mockUploadFile).toHaveBeenCalled();
    });

    it("should upload file with entity association", async () => {
      mockUploadFile.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: {
            id: "file-new",
            entity_type: "Student",
            entity_id: "student-123",
          },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/files/upload")
        .send({ entity_type: "Student", entity_id: "student-123" })
        .expect(201);

      expect(response.body.data.entity_type).toBe("Student");
      expect(response.body.data.entity_id).toBe("student-123");
    });

    it("should handle file upload error", async () => {
      mockUploadFile.mockImplementation((req: any, res: any) => {
        res.status(400).json({
          success: false,
          message: "File size exceeds maximum allowed size",
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/files/upload")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe("PATCH /files/upload/:id", () => {
    it("should update an existing file", async () => {
      const updateData = { name: "renamed-file.pdf", description: "Updated description" };

      mockUpdateFile.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { id: "file-123", ...updateData },
        });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/files/upload/file-123")
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("renamed-file.pdf");
      expect(mockUpdateFile).toHaveBeenCalled();
    });

    it("should return 404 for non-existent file", async () => {
      mockUpdateFile.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "File not found" });
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/files/upload/non-existent")
        .send({ name: "new-name.pdf" })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("DELETE /files", () => {
    it("should delete multiple files", async () => {
      mockDeleteFile.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "Files deleted", deleted: 2 });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/files")
        .send({ ids: ["file-1", "file-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteFile).toHaveBeenCalled();
    });

    it("should handle partial delete failure", async () => {
      mockDeleteFile.mockImplementation((req: any, res: any) => {
        res.status(207).json({
          success: true,
          deleted: ["file-1"],
          failed: [{ id: "file-2", reason: "File is in use" }],
        });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/files")
        .send({ ids: ["file-1", "file-2"] })
        .expect(207);

      expect(response.body.failed).toHaveLength(1);
    });
  });

  describe("DELETE /files/:fileId", () => {
    it("should delete a single file", async () => {
      mockDeleteFile.mockImplementation((req: any, res: any) => {
        res.json({ success: true, message: "File deleted" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/files/file-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteFile).toHaveBeenCalled();
    });

    it("should return 404 for non-existent file", async () => {
      mockDeleteFile.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "File not found" });
      });

      const response = await request(app)
        .delete("/api/v1/fahrschule/files/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /files/analytics", () => {
    it("should get file analytics", async () => {
      mockGetFileAnalytics.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            totalFiles: 150,
            totalSize: 1048576000,
            filesByType: {
              "application/pdf": 50,
              "image/jpeg": 75,
              "image/png": 25,
            },
          },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/files/analytics").expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalFiles).toBe(150);
      expect(mockGetFileAnalytics).toHaveBeenCalled();
    });

    it("should return empty analytics when no files exist", async () => {
      mockGetFileAnalytics.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: { totalFiles: 0, totalSize: 0, filesByType: {} },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/files/analytics").expect(200);

      expect(response.body.data.totalFiles).toBe(0);
    });
  });

  describe("GET /files/signed-url/:fileId", () => {
    it("should get signed URL for private file", async () => {
      mockGetSignedFileUrl.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            signedUrl: "https://s3.example.com/files/private-file.pdf?signature=xxx&expires=123",
            expiresAt: new Date(Date.now() + 3600000).toISOString(),
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files/signed-url/file-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.signedUrl).toContain("signature");
      expect(mockGetSignedFileUrl).toHaveBeenCalled();
    });

    it("should return 404 for non-existent file", async () => {
      mockGetSignedFileUrl.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "File not found" });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files/signed-url/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("GET /files/download/:fileId", () => {
    it("should download a file", async () => {
      mockDownloadFile.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: {
            downloadUrl: "https://s3.example.com/files/document.pdf?download=true",
            filename: "document.pdf",
          },
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files/download/file-123")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDownloadFile).toHaveBeenCalled();
    });

    it("should return 404 for non-existent file", async () => {
      mockDownloadFile.mockImplementation((req: any, res: any) => {
        res.status(404).json({ success: false, message: "File not found" });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files/download/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass file ID correctly to GET controller", async () => {
      mockGetFile.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app).get("/api/v1/fahrschule/files/test-file-id").expect(200);

      expect(response.body.params.fileId).toBe("test-file-id");
    });

    it("should pass file ID correctly to signed-url controller", async () => {
      mockGetSignedFileUrl.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files/signed-url/my-file-id")
        .expect(200);

      expect(response.body.params.fileId).toBe("my-file-id");
    });

    it("should pass file ID correctly to download controller", async () => {
      mockDownloadFile.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files/download/download-file-id")
        .expect(200);

      expect(response.body.params.fileId).toBe("download-file-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [],
          pagination: { total: 0, page: 1, limit: 10 },
        });
      });

      const response = await request(app).get("/api/v1/fahrschule/files").expect(200);

      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/v1/fahrschule/files").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("File Types", () => {
    it("should handle PDF files", async () => {
      mockUploadFile.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "file-1", type: "application/pdf", name: "document.pdf" },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/files/upload")
        .send({})
        .expect(201);

      expect(response.body.data.type).toBe("application/pdf");
    });

    it("should handle image files", async () => {
      mockUploadFile.mockImplementation((req: any, res: any) => {
        res.status(201).json({
          success: true,
          data: { id: "file-2", type: "image/jpeg", name: "photo.jpg" },
        });
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/files/upload")
        .send({})
        .expect(201);

      expect(response.body.data.type).toBe("image/jpeg");
    });
  });

  describe("Entity Associations", () => {
    it("should list files for a student", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [
            { id: "file-1", entity_type: "Student", entity_id: "student-123" },
            { id: "file-2", entity_type: "Student", entity_id: "student-123" },
          ],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files?entity_type=Student&entity_id=student-123")
        .expect(200);

      expect(response.body.data).toHaveLength(2);
    });

    it("should list files for an instructor", async () => {
      mockListFiles.mockImplementation((req: any, res: any) => {
        res.json({
          success: true,
          data: [{ id: "file-1", entity_type: "Instructor", entity_id: "instructor-123" }],
        });
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/files?entity_type=Instructor&entity_id=instructor-123")
        .expect(200);

      expect(response.body.data[0].entity_type).toBe("Instructor");
    });
  });
});
