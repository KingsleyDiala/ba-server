/**
 * Document Routes Integration Tests
 *
 * Tests the document API endpoints for:
 * - Document template CRUD operations
 * - Student document generation and signing
 * - Document layout configuration
 * - Document expiration tracking
 * - Permission-based access control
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
jest.unstable_mockModule("../../../src/middleware/auditLogMiddleware.js", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
  auditAction: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock express-fileupload
jest.unstable_mockModule("express-fileupload", () => ({
  __esModule: true,
  default: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// Mock document controllers
const mockCreateTemplate = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockUpdateTemplate = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetTemplates = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockGetTemplateById = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockDeleteTemplate = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockDisableTemplate = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockReactivateTemplate = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockPreviewTemplate = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGenerateDocument = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockSignDocument = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetDocuments = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockDownloadDocument = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockAutoGenerate = jest.fn((req: any, res: any) => res.status(201).json({ success: true }));
const mockGetExpiring = jest.fn((req: any, res: any) => res.json({ success: true, data: [] }));
const mockExportData = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetTemplateDependencies = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockBulkUpdateStatus = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockBulkAssignBranches = jest.fn((req: any, res: any) => res.json({ success: true }));

jest.unstable_mockModule("../../../src/controllers/document-controller.js", () => ({
  __esModule: true,
  createTemplateController: mockCreateTemplate,
  updateTemplateController: mockUpdateTemplate,
  getTemplatesController: mockGetTemplates,
  getTemplateByIdController: mockGetTemplateById,
  deleteTemplateController: mockDeleteTemplate,
  disableTemplateController: mockDisableTemplate,
  reactivateTemplateController: mockReactivateTemplate,
  previewTemplateController: mockPreviewTemplate,
  generateDocumentController: mockGenerateDocument,
  signDocumentController: mockSignDocument,
  getDocumentsController: mockGetDocuments,
  downloadDocumentController: mockDownloadDocument,
  autoGenerateController: mockAutoGenerate,
  getExpiringController: mockGetExpiring,
  exportDataController: mockExportData,
  getTemplateDependenciesController: mockGetTemplateDependencies,
  bulkUpdateStatusController: mockBulkUpdateStatus,
  bulkAssignBranchesController: mockBulkAssignBranches,
}));

// Mock document layout controllers
const mockUpdateLayoutConfig = jest.fn((req: any, res: any) => res.json({ success: true }));
const mockGetLayoutConfig = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));
const mockGetLayoutDefaults = jest.fn((req: any, res: any) => res.json({ success: true, data: {} }));

jest.unstable_mockModule("../../../src/controllers/document-layout-controller.js", () => ({
  __esModule: true,
  updateDocumentLayoutConfig: mockUpdateLayoutConfig,
  getDocumentLayoutConfig: mockGetLayoutConfig,
  getDocumentLayoutDefaults: mockGetLayoutDefaults,
}));

// Mock validators
jest.unstable_mockModule("../../../src/middleware/validators/document-validators.js", () => ({
  __esModule: true,
  validateCreateTemplate: jest.fn((req: any, res: any, next: any) => next()),
  validateUpdateTemplate: jest.fn((req: any, res: any, next: any) => next()),
  validateDocumentId: jest.fn((req: any, res: any, next: any) => next()),
  validateStudentId: jest.fn((req: any, res: any, next: any) => next()),
  validateSignatureUpload: jest.fn((req: any, res: any, next: any) => next()),
  validateDocumentQuery: jest.fn((req: any, res: any, next: any) => next()),
  validatePreviewTemplate: jest.fn((req: any, res: any, next: any) => next()),
  validateAutoGenerate: jest.fn((req: any, res: any, next: any) => next()),
  validateGenerateDocumentByType: jest.fn((req: any, res: any, next: any) => next()),
  validateGenerateDocumentParams: jest.fn((req: any, res: any, next: any) => next()),
}));

// Control flags for middleware behavior
let shouldAuthenticate = true;
let shouldAllowPermissions = true;

// Mock account auth middleware
const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = {
    id: "account-123",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-123",
    permissions: [
      "CREATE_DOCUMENT_TEMPLATE",
      "READ_DOCUMENT_TEMPLATE",
      "UPDATE_DOCUMENT_TEMPLATE",
      "DELETE_DOCUMENT_TEMPLATE",
      "CREATE_STUDENT_DOCUMENT",
      "READ_STUDENT_DOCUMENT",
      "UPDATE_STUDENT_DOCUMENT",
    ],
  };
  next();
});

const mockAuthorizePermissions = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

const mockRequireDocumentOwnerOrPermission = jest.fn(
  () => (req: any, res: any, next: any) => {
    if (!shouldAllowPermissions) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }
    next();
  }
);

jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  authorizeAccountPermissions: mockAuthorizePermissions,
  requireDocumentOwnerOrPermission: mockRequireDocumentOwnerOrPermission,
}));

describe("Document Routes Integration Tests", () => {
  let app: express.Express;
  let documentRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../src/routes/document-routes.js");
    documentRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/v1/documents", documentRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldAllowPermissions = true;
  });

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/v1/documents").expect(401);
    });

    it("should allow authenticated requests", async () => {
      mockGetDocuments.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [] });
      });
      const response = await request(app).get("/api/v1/documents").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe("Document Template Routes", () => {
    describe("POST /documents/templates", () => {
      it("should create a new document template", async () => {
        const templateData = {
          name: "Ausbildungsvertrag",
          type: "CONTRACT",
          content: "<p>Contract content</p>",
          required_signatures: ["STUDENT", "INSTRUCTOR"],
        };
        mockCreateTemplate.mockImplementation((req: any, res: any) => {
          res.status(201).json({ success: true, data: { id: "template-new", ...templateData } });
        });

        const response = await request(app)
          .post("/api/v1/documents/templates")
          .send(templateData)
          .expect(201);
        expect(response.body.data.name).toBe("Ausbildungsvertrag");
      });

      it("should return 403 without CREATE_DOCUMENT_TEMPLATE permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .post("/api/v1/documents/templates")
          .send({ name: "Test" })
          .expect(403);
      });
    });

    describe("GET /documents/templates", () => {
      it("should get all document templates", async () => {
        const mockTemplates = [
          { id: "template-1", name: "Ausbildungsvertrag", type: "CONTRACT" },
          { id: "template-2", name: "Prüfungsanmeldung", type: "REGISTRATION" },
        ];
        mockGetTemplates.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockTemplates });
        });

        const response = await request(app).get("/api/v1/documents/templates").expect(200);
        expect(response.body.data).toHaveLength(2);
      });

      it("should return 403 without READ_DOCUMENT_TEMPLATE permission", async () => {
        shouldAllowPermissions = false;
        await request(app).get("/api/v1/documents/templates").expect(403);
      });
    });

    describe("GET /documents/templates/dependencies", () => {
      it("should get template creation dependencies", async () => {
        const mockDependencies = {
          documentTypes: ["CONTRACT", "REGISTRATION", "CERTIFICATE"],
          signatureTypes: ["STUDENT", "INSTRUCTOR", "GUARDIAN"],
          placeholders: ["{{student_name}}", "{{date}}"],
        };
        mockGetTemplateDependencies.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockDependencies });
        });

        const response = await request(app)
          .get("/api/v1/documents/templates/dependencies")
          .expect(200);
        expect(response.body.data.documentTypes).toBeDefined();
      });
    });

    describe("PATCH /documents/templates/:id", () => {
      it("should update a document template", async () => {
        const updateData = { name: "Updated Template Name" };
        mockUpdateTemplate.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: { id: "template-123", ...updateData } });
        });

        const response = await request(app)
          .patch("/api/v1/documents/templates/template-123")
          .send(updateData)
          .expect(200);
        expect(response.body.data.name).toBe("Updated Template Name");
      });

      it("should return 403 without UPDATE_DOCUMENT_TEMPLATE permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .patch("/api/v1/documents/templates/template-123")
          .send({ name: "Updated" })
          .expect(403);
      });
    });

    describe("PATCH /documents/templates/:id/disable", () => {
      it("should disable a document template", async () => {
        mockDisableTemplate.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: { id: "template-123", disabled: true } });
        });

        const response = await request(app)
          .patch("/api/v1/documents/templates/template-123/disable")
          .expect(200);
        expect(response.body.data.disabled).toBe(true);
      });
    });

    describe("PATCH /documents/templates/:id/reactivate", () => {
      it("should reactivate a document template", async () => {
        mockReactivateTemplate.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: { id: "template-123", disabled: false } });
        });

        const response = await request(app)
          .patch("/api/v1/documents/templates/template-123/reactivate")
          .expect(200);
        expect(response.body.data.disabled).toBe(false);
      });
    });

    describe("POST /documents/templates/:id/preview", () => {
      it("should preview a document template", async () => {
        mockPreviewTemplate.mockImplementation((req: any, res: any) => {
          res.json({
            success: true,
            data: {
              html: "<p>Preview content with Max Mustermann</p>",
            },
          });
        });

        const response = await request(app)
          .post("/api/v1/documents/templates/template-123/preview")
          .send({ student_id: "student-123" })
          .expect(200);
        expect(response.body.data.html).toBeDefined();
      });
    });

    describe("DELETE /documents/templates/:id", () => {
      it("should delete a document template", async () => {
        mockDeleteTemplate.mockImplementation((req: any, res: any) => {
          res.json({ success: true, message: "Template deleted" });
        });

        const response = await request(app)
          .delete("/api/v1/documents/templates/template-123")
          .expect(200);
        expect(response.body.success).toBe(true);
      });

      it("should return 403 without DELETE_DOCUMENT_TEMPLATE permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .delete("/api/v1/documents/templates/template-123")
          .expect(403);
      });
    });
  });

  describe("Student Document Routes", () => {
    describe("POST /documents/generate/:documentType/:studentId", () => {
      it("should generate a student document", async () => {
        mockGenerateDocument.mockImplementation((req: any, res: any) => {
          res.status(201).json({
            success: true,
            data: {
              id: "doc-new",
              type: "CONTRACT",
              student_id: "student-123",
              status: "GENERATED",
            },
          });
        });

        const response = await request(app)
          .post("/api/v1/documents/generate/CONTRACT/student-123")
          .expect(201);
        expect(response.body.data.type).toBe("CONTRACT");
        expect(response.body.data.status).toBe("GENERATED");
      });

      it("should return 403 without CREATE_STUDENT_DOCUMENT permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .post("/api/v1/documents/generate/CONTRACT/student-123")
          .expect(403);
      });
    });

    describe("POST /documents/:id/sign", () => {
      it("should sign a student document", async () => {
        mockSignDocument.mockImplementation((req: any, res: any) => {
          res.json({
            success: true,
            data: {
              id: "doc-123",
              status: "SIGNED",
              signed_at: new Date().toISOString(),
            },
          });
        });

        const response = await request(app)
          .post("/api/v1/documents/doc-123/sign")
          .send({ signature_type: "STUDENT" })
          .expect(200);
        expect(response.body.data.status).toBe("SIGNED");
      });

      it("should return 403 without UPDATE_STUDENT_DOCUMENT permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .post("/api/v1/documents/doc-123/sign")
          .expect(403);
      });
    });

    describe("GET /documents", () => {
      it("should get all student documents", async () => {
        const mockDocuments = [
          { id: "doc-1", type: "CONTRACT", status: "SIGNED" },
          { id: "doc-2", type: "REGISTRATION", status: "PENDING" },
        ];
        mockGetDocuments.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockDocuments });
        });

        const response = await request(app).get("/api/v1/documents").expect(200);
        expect(response.body.data).toHaveLength(2);
      });

      it("should support query parameters for filtering", async () => {
        mockGetDocuments.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: [], query: req.query });
        });

        const response = await request(app)
          .get("/api/v1/documents?student_id=student-123&status=SIGNED")
          .expect(200);
        expect(response.body.query.student_id).toBe("student-123");
        expect(response.body.query.status).toBe("SIGNED");
      });
    });

    describe("GET /documents/:id/download", () => {
      it("should download a document", async () => {
        mockDownloadDocument.mockImplementation((req: any, res: any) => {
          res.json({
            success: true,
            data: {
              url: "https://s3.amazonaws.com/documents/doc-123.pdf",
              filename: "Ausbildungsvertrag_MaxMustermann.pdf",
            },
          });
        });

        const response = await request(app)
          .get("/api/v1/documents/doc-123/download")
          .expect(200);
        expect(response.body.data.url).toBeDefined();
      });
    });

    describe("POST /documents/auto-generate/:studentId", () => {
      it("should auto-generate documents for a student", async () => {
        mockAutoGenerate.mockImplementation((req: any, res: any) => {
          res.status(201).json({
            success: true,
            data: {
              generated: 3,
              documents: [
                { id: "doc-1", type: "CONTRACT" },
                { id: "doc-2", type: "REGISTRATION" },
                { id: "doc-3", type: "PRIVACY" },
              ],
            },
          });
        });

        const response = await request(app)
          .post("/api/v1/documents/auto-generate/student-123")
          .expect(201);
        expect(response.body.data.generated).toBe(3);
      });

      it("should return 403 without CREATE_STUDENT_DOCUMENT permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .post("/api/v1/documents/auto-generate/student-123")
          .expect(403);
      });
    });

    describe("GET /documents/expiring", () => {
      it("should get expiring documents", async () => {
        const mockExpiring = [
          { id: "doc-1", expires_at: "2024-02-01", student: { name: "Max Mustermann" } },
          { id: "doc-2", expires_at: "2024-02-15", student: { name: "Anna Schmidt" } },
        ];
        mockGetExpiring.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockExpiring });
        });

        const response = await request(app).get("/api/v1/documents/expiring").expect(200);
        expect(response.body.data).toHaveLength(2);
      });
    });

    describe("GET /documents/export/:studentId", () => {
      it("should export student document data", async () => {
        mockExportData.mockImplementation((req: any, res: any) => {
          res.json({
            success: true,
            data: {
              student: { id: "student-123", name: "Max Mustermann" },
              documents: [
                { type: "CONTRACT", status: "SIGNED" },
                { type: "REGISTRATION", status: "PENDING" },
              ],
            },
          });
        });

        const response = await request(app)
          .get("/api/v1/documents/export/student-123")
          .expect(200);
        expect(response.body.data.documents).toHaveLength(2);
      });
    });
  });

  describe("Document Layout Configuration Routes", () => {
    describe("GET /documents/layout-config/defaults", () => {
      it("should get default layout configuration options", async () => {
        const mockDefaults = {
          fonts: ["Arial", "Helvetica", "Times New Roman"],
          fontSizes: [10, 11, 12, 14, 16],
          margins: { top: 20, bottom: 20, left: 20, right: 20 },
          headerOptions: ["LOGO_LEFT", "LOGO_CENTER", "LOGO_RIGHT"],
        };
        mockGetLayoutDefaults.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockDefaults });
        });

        const response = await request(app)
          .get("/api/v1/documents/layout-config/defaults")
          .expect(200);
        expect(response.body.data.fonts).toBeDefined();
      });
    });

    describe("PATCH /documents/layout-config", () => {
      it("should update the global document layout configuration", async () => {
        const updateData = {
          font: "Helvetica",
          fontSize: 12,
          logoPosition: "LEFT",
        };
        mockUpdateLayoutConfig.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: updateData });
        });

        const response = await request(app)
          .patch("/api/v1/documents/layout-config")
          .send(updateData)
          .expect(200);
        expect(response.body.data.font).toBe("Helvetica");
      });

      it("should return 403 without UPDATE_DOCUMENT_TEMPLATE permission", async () => {
        shouldAllowPermissions = false;
        await request(app)
          .patch("/api/v1/documents/layout-config")
          .send({ font: "Arial" })
          .expect(403);
      });
    });

    describe("GET /documents/layout-config", () => {
      it("should get the global document layout configuration", async () => {
        const mockConfig = {
          font: "Helvetica",
          fontSize: 12,
          logoPosition: "LEFT",
          headerEnabled: true,
          footerEnabled: true,
        };
        mockGetLayoutConfig.mockImplementation((req: any, res: any) => {
          res.json({ success: true, data: mockConfig });
        });

        const response = await request(app)
          .get("/api/v1/documents/layout-config")
          .expect(200);
        expect(response.body.data.font).toBe("Helvetica");
      });
    });
  });

  describe("Route Parameter Validation", () => {
    it("should pass document ID correctly to sign controller", async () => {
      mockSignDocument.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/documents/test-doc-id/sign")
        .expect(200);
      expect(response.body.params.id).toBe("test-doc-id");
    });

    it("should pass studentId correctly to generate controller", async () => {
      mockGenerateDocument.mockImplementation((req: any, res: any) => {
        res.status(201).json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/documents/generate/CONTRACT/test-student-id")
        .expect(201);
      expect(response.body.params.studentId).toBe("test-student-id");
      expect(response.body.params.documentType).toBe("CONTRACT");
    });

    it("should pass template ID correctly to preview controller", async () => {
      mockPreviewTemplate.mockImplementation((req: any, res: any) => {
        res.json({ success: true, params: req.params });
      });

      const response = await request(app)
        .post("/api/v1/documents/templates/test-template-id/preview")
        .expect(200);
      expect(response.body.params.id).toBe("test-template-id");
    });
  });

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      mockGetDocuments.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], pagination: { total: 0, page: 1, limit: 10 } });
      });

      const response = await request(app).get("/api/v1/documents").expect(200);
      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format for auth errors", async () => {
      shouldAuthenticate = false;
      const response = await request(app).get("/api/v1/documents").expect(401);
      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent error response format for permission errors", async () => {
      shouldAllowPermissions = false;
      const response = await request(app).get("/api/v1/documents").expect(403);
      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty documents list", async () => {
      mockGetDocuments.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0 });
      });

      const response = await request(app).get("/api/v1/documents").expect(200);
      expect(response.body.data).toHaveLength(0);
    });

    it("should handle empty templates list", async () => {
      mockGetTemplates.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], total: 0 });
      });

      const response = await request(app).get("/api/v1/documents/templates").expect(200);
      expect(response.body.data).toHaveLength(0);
    });

    it("should handle no expiring documents", async () => {
      mockGetExpiring.mockImplementation((req: any, res: any) => {
        res.json({ success: true, data: [], message: "No expiring documents" });
      });

      const response = await request(app).get("/api/v1/documents/expiring").expect(200);
      expect(response.body.data).toHaveLength(0);
    });
  });
});
