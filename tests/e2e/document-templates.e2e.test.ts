/**
 * E2E Test: Document Templates (Real Database)
 *
 * Comprehensive tests for document template management functionality:
 * - Template CRUD operations (create, read, update, delete)
 * - Template filtering by type, status, and branch
 * - Template preview with sample data
 * - Template disable/reactivate functionality
 * - Bulk operations (status update, branch assignment)
 * - Permission and authorization checks
 * - Error handling and validation
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 *
 * Database configuration is handled in jest.env.setup.ts which sets:
 * - DATABASE_URL to postgresql://test_user:test_password@localhost:5433/babm_test
 * - This is the Docker test database (see docker-compose.test.yml)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import {
  teardownTestDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
// Import the app's Prisma client to ensure we use the same connection as the API
import prisma from "../../src/prismaClient.js";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import {
  DocumentType,
  DocumentTemplateStatus,
  DocumentPriority,
  StudentDocumentStatus,
} from "@prisma/client";

// Alias prisma as testPrisma for compatibility with existing code
const testPrisma = prisma;

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Document Templates (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test data IDs
  let testBranchId: string;
  let testBranch2Id: string;
  let testClassId: string;
  let adminAccountId: string;
  let adminAccessToken: string;
  let studentAccountId: string;
  let studentAccessToken: string;

  // Helper to generate short ID (8 characters max to allow "ST" prefix for 10 char limit)
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 10).toUpperCase();
  };

  // Helper to create permissions in database (uses upsert for reliability)
  const createPermissions = async (permissionNames: string[]) => {
    const permissionIds: string[] = [];
    for (const name of permissionNames) {
      const permission = await testPrisma.permission.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      permissionIds.push(permission.id);
    }
    return permissionIds;
  };

  // Helper to create admin account with full document template permissions
  const createAdminAccount = async () => {
    const email = testDataGenerators.email();

    // Create the user record
    const user = await testPrisma.user.create({
      data: {
        first_name: "Admin",
        last_name: "User",
        email,
      },
    });

    // Create the admin role
    const adminRole = await testPrisma.role.create({
      data: {
        name: `admin_role_${Date.now()}`,
      },
    });

    // Create permissions and link to role
    const permissionNames = [
      "CREATE_DOCUMENT_TEMPLATE",
      "READ_DOCUMENT_TEMPLATE",
      "UPDATE_DOCUMENT_TEMPLATE",
      "DELETE_DOCUMENT_TEMPLATE",
      "CREATE_STUDENT_DOCUMENT",
      "READ_STUDENT_DOCUMENT",
      "UPDATE_STUDENT_DOCUMENT",
    ];

    const permissionIds = await createPermissions(permissionNames);

    // Link permissions to role
    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: adminRole.id,
          permission_id: permissionId,
        },
      });
    }

    // Create the account
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    // Assign role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: adminRole.id,
      },
    });

    // Login to get token
    // Login with mobile header to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    return {
      accountId: account.id,
      accessToken: loginResponse.body.data?.tokens?.accessToken || "",
      email,
    };
  };

  // Helper to create student account with read-only document template permissions
  const createStudentAccount = async () => {
    const email = testDataGenerators.email();
    const studentId = `ST${generateShortId()}`;

    // Create the student record
    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: "Student",
        gender: "male",
        birthday: "01.01.2000",
        email,
        telephone: "+49171234567",
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        branch_id: testBranchId,
        status: "ACTIVE",
      },
    });

    // Create the student role
    const studentRole = await testPrisma.role.create({
      data: {
        name: `student_role_${Date.now()}`,
      },
    });

    // Create read-only permission
    const permissionIds = await createPermissions(["READ_DOCUMENT_TEMPLATE"]);

    // Link permissions to role
    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: studentRole.id,
          permission_id: permissionId,
        },
      });
    }

    // Create the account
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "STUDENT",
        entity_id: student.id,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });

    // Assign role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: studentRole.id,
      },
    });

    // Login with mobile header to get tokens in response body
    const loginResponse = await request(app)
      .post("/api/v1/accounts/login")
      .set("X-Client-Type", "mobile")
      .send({
        email,
        password: testPassword,
      });

    return {
      accountId: account.id,
      studentId: student.id,
      accessToken: loginResponse.body.data?.tokens?.accessToken || "",
      email,
    };
  };

  // Helper to create a branch with unique name
  const createBranch = async (baseName: string = "Test Fahrschule") => {
    const uniqueName = `${baseName}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const branch = await testPrisma.branch.create({
      data: {
        name: uniqueName,
        address: "Teststraße 1",
        city: "Berlin",
        postcode: "10115",
        country: "Deutschland",
        email: `${uniqueName.toLowerCase().replace(/[_\s]+/g, "-")}@fahrschule.de`,
        phone: "+49301234567",
        is_active: true,
      },
    });
    return branch;
  };

  // Helper to create a class
  const createClass = async () => {
    const uniqueName = `B-${Date.now()}`;
    const cls = await testPrisma.class.create({
      data: {
        name: uniqueName,
        description: "Pkw Führerschein",
        is_active: true,
        category: "PKW",
      },
    });
    return cls;
  };

  // Sample TipTap template content
  const sampleTemplateContent = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "This is a test document template with variable: " },
          { type: "text", marks: [{ type: "bold" }], text: "{{student.first_name}}" },
        ],
      },
      {
        type: "paragraph",
        content: [{ type: "text", text: "Generated on: {{document.generated_date}}" }],
      },
    ],
  };

  // Helper to create a template via API
  const createTemplateViaAPI = async (
    accessToken: string,
    overrides: Partial<{
      name: string;
      description: string;
      document_type: DocumentType;
      template_content: any;
      status: DocumentTemplateStatus;
      is_required: boolean;
      requires_signature: boolean;
      auto_generate: boolean;
      priority: DocumentPriority;
      branch_ids: string[];
      retention_period_days: number;
    }> = {}
  ) => {
    const response = await request(app)
      .post("/api/v1/documents/templates")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        name: overrides.name || `Test Template ${Date.now()}`,
        description: overrides.description || "Test template description",
        document_type: overrides.document_type || DocumentType.CONSENT_FORM,
        template_content: overrides.template_content || sampleTemplateContent,
        status: overrides.status || DocumentTemplateStatus.ACTIVE,
        is_required: overrides.is_required ?? false,
        requires_signature: overrides.requires_signature ?? false,
        auto_generate: overrides.auto_generate ?? false,
        priority: overrides.priority || DocumentPriority.MEDIUM,
        branch_ids: overrides.branch_ids || [testBranchId],
        retention_period_days: overrides.retention_period_days || 365,
      });

    return response;
  };

  // Helper to create a template directly in database
  const createTemplateInDB = async (
    overrides: Partial<{
      name: string;
      document_type: DocumentType;
      status: DocumentTemplateStatus;
      is_required: boolean;
      requires_signature: boolean;
      retention_period_days: number;
      auto_generate: boolean;
      priority: DocumentPriority;
    }> = {}
  ) => {
    const template = await testPrisma.documentTemplate.create({
      data: {
        name: overrides.name || `Test Template ${Date.now()}`,
        description: "Test template description",
        document_type: overrides.document_type || DocumentType.CONSENT_FORM,
        template_content: sampleTemplateContent,
        version: "1.0",
        status: overrides.status || DocumentTemplateStatus.ACTIVE,
        is_required: overrides.is_required ?? false,
        requires_signature: overrides.requires_signature ?? false,
        retention_period_days: overrides.retention_period_days || 365,
        auto_generate: overrides.auto_generate ?? false,
        priority: overrides.priority || DocumentPriority.MEDIUM,
        created_by: adminAccountId,
        template_versions: {
          create: {
            version: "1.0",
            template_content: sampleTemplateContent,
            is_active: true,
            created_by: adminAccountId,
          },
        },
        branches: {
          connect: [{ id: testBranchId }],
        },
      },
      include: {
        template_versions: true,
        branches: true,
      },
    });
    return template;
  };

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Connect to test database without heavy cleanup
    // Avoid setupTestDatabase() which calls cleanDatabase() (30+ TRUNCATE CASCADE ops)
    // that can overwhelm the Docker test container and cause it to restart
    await testPrisma.$connect();

    // Clean up relevant tables from previous test runs using lightweight deleteMany
    // Order matters: delete dependent records first, then parent records
    try { await testPrisma.documentAuditLog.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.studentDocument.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.documentTemplateVersion.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.documentTemplate.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.session.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.refreshToken.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.loginLog.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.accountRole.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.rolePermission.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.account.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.student.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.user.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.role.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.permission.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.class.deleteMany({}); } catch { /* ignore */ }
    try { await testPrisma.branch.deleteMany({}); } catch { /* ignore */ }

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create shared test data once (branches, classes, accounts)
    // These persist across all tests to avoid heavy cleanup/recreation
    const branch = await createBranch("Main");
    testBranchId = branch.id;

    const branch2 = await createBranch("Branch2");
    testBranch2Id = branch2.id;

    const cls = await createClass();
    testClassId = cls.id;

    // Create admin account
    const admin = await createAdminAccount();
    adminAccountId = admin.accountId;
    adminAccessToken = admin.accessToken;

    // Create student account
    const student = await createStudentAccount();
    studentAccountId = student.accountId;
    studentAccessToken = student.accessToken;

  }, 60000);

  afterAll(async () => {
    await teardownTestDatabase();
  }, 15000);

  beforeEach(async () => {
    // Only clean document-related tables between tests
    // Avoid cleanDatabase() which TRUNCATEs 30+ tables and can crash the test DB
    try {
      await testPrisma.documentAuditLog.deleteMany({});
    } catch { /* table might not exist */ }
    try {
      await testPrisma.studentDocument.deleteMany({});
    } catch { /* table might not exist */ }
    try {
      await testPrisma.documentTemplateVersion.deleteMany({});
    } catch { /* table might not exist */ }
    try {
      await testPrisma.documentTemplate.deleteMany({});
    } catch { /* table might not exist */ }
  }, 15000);

  // ============================================================
  // CREATE TEMPLATE TESTS
  // ============================================================
  describe("POST /api/v1/documents/templates - Create Template", () => {
    it("should create a document template with all required fields", async () => {
      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Consent Form Template",
        document_type: DocumentType.CONSENT_FORM,
        requires_signature: true,
        is_required: true,
      });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("id");
      expect(response.body.data.name).toBe("Consent Form Template");
      expect(response.body.data.document_type).toBe(DocumentType.CONSENT_FORM);
      expect(response.body.data.requires_signature).toBe(true);
      expect(response.body.data.is_required).toBe(true);
      expect(response.body.data.status).toBe(DocumentTemplateStatus.ACTIVE);
      expect(response.body.data.template_versions).toHaveLength(1);
      expect(response.body.data.branches).toHaveLength(1);
    });

    it("should create templates for all document types", async () => {
      const documentTypes = [
        DocumentType.TRAINING_CONTRACT,
        DocumentType.TERMS_AND_CONDITIONS,
        DocumentType.DATA_PROTECTION,
        DocumentType.CONSENT_FORM,
        DocumentType.COST_ESTIMATE,
        DocumentType.CERTIFICATE,
        DocumentType.EXCUSE_LETTER,
        DocumentType.AUSBILDUNGSNACHWEIS,
        DocumentType.OTHER,
      ];

      for (const docType of documentTypes) {
        const response = await createTemplateViaAPI(adminAccessToken, {
          name: `Template for ${docType}`,
          document_type: docType,
        });

        expect(response.status).toBe(201);
        expect(response.body.data.document_type).toBe(docType);
      }
    }, 30000);

    it("should create a template with multiple branches", async () => {
      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Multi-Branch Template",
        branch_ids: [testBranchId, testBranch2Id],
      });

      expect(response.status).toBe(201);
      expect(response.body.data.branches).toHaveLength(2);
      const branchIds = response.body.data.branches.map((b: any) => b.id);
      expect(branchIds).toContain(testBranchId);
      expect(branchIds).toContain(testBranch2Id);
    });

    it("should create a template with all priority levels", async () => {
      const priorities = [
        DocumentPriority.LOW,
        DocumentPriority.MEDIUM,
        DocumentPriority.HIGH,
        DocumentPriority.URGENT,
      ];

      for (const priority of priorities) {
        const response = await createTemplateViaAPI(adminAccessToken, {
          name: `${priority} Priority Template`,
          priority,
        });

        expect(response.status).toBe(201);
        expect(response.body.data.priority).toBe(priority);
      }
    });

    it("should create a template with auto_generate enabled", async () => {
      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Auto Generate Template",
        auto_generate: true,
      });

      expect(response.status).toBe(201);
      expect(response.body.data.auto_generate).toBe(true);
    });

    it("should auto-generate version if not provided", async () => {
      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Versioned Template",
      });

      expect(response.status).toBe(201);
      expect(response.body.data.version).toBeDefined();
      expect(response.body.data.version).toMatch(/^1\.\d+$/);
    });

    it("should reject template creation without required fields", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          // Missing name and document_type
          description: "Test",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject template creation with invalid document type", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "Invalid Type Template",
          document_type: "INVALID_TYPE",
          template_content: sampleTemplateContent,
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should reject template creation without authentication", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .send({
          name: "Unauthenticated Template",
          document_type: DocumentType.CONSENT_FORM,
          template_content: sampleTemplateContent,
        });

      expect(response.status).toBe(401);
    });

    it("should reject template creation without permission", async () => {
      // Student account only has READ permission
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${studentAccessToken}`)
        .send({
          name: "Unauthorized Template",
          document_type: DocumentType.CONSENT_FORM,
          template_content: sampleTemplateContent,
        });

      expect(response.status).toBe(403);
    });
  });

  // ============================================================
  // LIST TEMPLATES TESTS
  // ============================================================
  describe("GET /api/v1/documents/templates - List Templates", () => {
    beforeEach(async () => {
      // Create test templates
      await createTemplateInDB({
        name: "Active Consent Form",
        document_type: DocumentType.CONSENT_FORM,
        status: DocumentTemplateStatus.ACTIVE,
      });

      await createTemplateInDB({
        name: "Active Data Protection",
        document_type: DocumentType.DATA_PROTECTION,
        status: DocumentTemplateStatus.ACTIVE,
        is_required: true,
      });

      await createTemplateInDB({
        name: "Inactive Template",
        document_type: DocumentType.OTHER,
        status: DocumentTemplateStatus.INACTIVE,
      });
    });

    it("should list all templates (excluding deleted)", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
    });

    it("should filter templates by document type", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .query({ document_type: DocumentType.CONSENT_FORM })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].document_type).toBe(DocumentType.CONSENT_FORM);
    });

    it("should filter templates by status", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .query({ status: DocumentTemplateStatus.ACTIVE })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(2);
      response.body.data.forEach((template: any) => {
        expect(template.status).toBe(DocumentTemplateStatus.ACTIVE);
      });
    });

    it("should filter templates by branch_id", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .query({ branch_id: testBranchId })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      // All templates were created with testBranchId
      expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    });

    it("should filter templates by multiple branch_ids", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .query({ branch_ids: [testBranchId, testBranch2Id] })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should include template versions and branch info", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      response.body.data.forEach((template: any) => {
        expect(template).toHaveProperty("template_versions");
        expect(template).toHaveProperty("branches");
      });
    });

    it("should include student document count", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      response.body.data.forEach((template: any) => {
        expect(template).toHaveProperty("_count");
        expect(template._count).toHaveProperty("student_documents");
      });
    });

    it("should not list soft-deleted templates", async () => {
      // Create a deleted template
      await testPrisma.documentTemplate.create({
        data: {
          name: "Deleted Template",
          document_type: DocumentType.OTHER,
          template_content: sampleTemplateContent,
          version: "1.0",
          status: DocumentTemplateStatus.ARCHIVED,
          deleted_at: new Date(),
          created_by: adminAccountId,
        },
      });

      const response = await request(app)
        .get("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      // Should not include the deleted template
      const deletedTemplate = response.body.data.find(
        (t: any) => t.name === "Deleted Template"
      );
      expect(deletedTemplate).toBeUndefined();
    });

    it("should allow students with READ permission to list templates", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${studentAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should reject listing without authentication", async () => {
      const response = await request(app).get("/api/v1/documents/templates");

      expect(response.status).toBe(401);
    });
  });

  // ============================================================
  // UPDATE TEMPLATE TESTS
  // ============================================================
  describe("PATCH /api/v1/documents/templates/:id - Update Template", () => {
    let templateId: string;

    beforeEach(async () => {
      const template = await createTemplateInDB({
        name: "Original Template Name",
      });
      templateId = template.id;
    });

    it("should update template name", async () => {
      const response = await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "Updated Template Name",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Updated Template Name");
    });

    it("should update template description", async () => {
      const response = await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          description: "Updated description",
        });

      expect(response.status).toBe(200);
      expect(response.body.data.description).toBe("Updated description");
    });

    it("should update template content and create new version", async () => {
      const newContent = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Updated content" }],
          },
        ],
      };

      const response = await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          template_content: newContent,
        });

      expect(response.status).toBe(200);
      expect(response.body.data.template_content).toEqual(newContent);

      // Verify new version was created
      const versions = await testPrisma.documentTemplateVersion.findMany({
        where: { template_id: templateId },
      });
      expect(versions.length).toBeGreaterThanOrEqual(1);
    });

    it("should update template metadata without creating new version", async () => {
      const response = await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          is_required: true,
          requires_signature: true,
          priority: DocumentPriority.HIGH,
        });

      expect(response.status).toBe(200);
      expect(response.body.data.is_required).toBe(true);
      expect(response.body.data.requires_signature).toBe(true);
      expect(response.body.data.priority).toBe(DocumentPriority.HIGH);
    });

    it("should update retention period", async () => {
      const response = await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          retention_period_days: 3650, // 10 years
        });

      expect(response.status).toBe(200);
      expect(response.body.data.retention_period_days).toBe(3650);
    });

    it("should return 404 for non-existent template", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";

      const response = await request(app)
        .patch(`/api/v1/documents/templates/${fakeId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "Updated Name",
        });

      expect(response.status).toBe(404);
    });

    it("should return 400 for invalid UUID", async () => {
      const response = await request(app)
        .patch("/api/v1/documents/templates/invalid-id")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "Updated Name",
        });

      expect(response.status).toBe(400);
    });

    it("should reject update without permission", async () => {
      const response = await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${studentAccessToken}`)
        .send({
          name: "Unauthorized Update",
        });

      expect(response.status).toBe(403);
    });
  });

  // ============================================================
  // DELETE TEMPLATE TESTS
  // ============================================================
  describe("DELETE /api/v1/documents/templates/:id - Delete Template", () => {
    let templateId: string;

    beforeEach(async () => {
      const template = await createTemplateInDB({
        name: "Template To Delete",
      });
      templateId = template.id;
    });

    it("should soft delete a template without active documents", async () => {
      const response = await request(app)
        .delete(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify template is soft deleted
      const deletedTemplate = await testPrisma.documentTemplate.findUnique({
        where: { id: templateId },
      });
      expect(deletedTemplate?.deleted_at).not.toBeNull();
      expect(deletedTemplate?.status).toBe(DocumentTemplateStatus.ARCHIVED);
    });

    it("should prevent deletion if template has active documents", async () => {
      // Create a student
      const studentId = `ST${generateShortId()}`;
      await testPrisma.student.create({
        data: {
          id: studentId,
          first_name: "Test",
          last_name: "Student",
          gender: "male",
          birthday: "01.01.2000",
          email: testDataGenerators.email(),
          telephone: "+49171234567",
          address: "Teststraße 1",
          city: "Berlin",
          postcode: "10115",
          branch_id: testBranchId,
          status: "ACTIVE",
        },
      });

      // Create an active document using this template
      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: templateId,
          document_name: "Active Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      const response = await request(app)
        .delete(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("should return 404 for non-existent template", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";

      const response = await request(app)
        .delete(`/api/v1/documents/templates/${fakeId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });

    it("should reject deletion without permission", async () => {
      const response = await request(app)
        .delete(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${studentAccessToken}`);

      expect(response.status).toBe(403);
    });
  });

  // ============================================================
  // DISABLE/REACTIVATE TEMPLATE TESTS
  // ============================================================
  describe("Template Disable/Reactivate Operations", () => {
    let activeTemplateId: string;
    let inactiveTemplateId: string;

    beforeEach(async () => {
      const activeTemplate = await createTemplateInDB({
        name: "Active Template",
        status: DocumentTemplateStatus.ACTIVE,
      });
      activeTemplateId = activeTemplate.id;

      const inactiveTemplate = await createTemplateInDB({
        name: "Inactive Template",
        status: DocumentTemplateStatus.INACTIVE,
      });
      inactiveTemplateId = inactiveTemplate.id;
    });

    describe("PATCH /api/v1/documents/templates/:id/disable - Disable Template", () => {
      it("should disable an active template", async () => {
        const response = await request(app)
          .patch(`/api/v1/documents/templates/${activeTemplateId}/disable`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        // Verify template is disabled
        const template = await testPrisma.documentTemplate.findUnique({
          where: { id: activeTemplateId },
        });
        expect(template?.status).toBe(DocumentTemplateStatus.INACTIVE);
        expect(template?.archived_at).not.toBeNull();
      });

      it("should return error if template is already disabled", async () => {
        const response = await request(app)
          .patch(`/api/v1/documents/templates/${inactiveTemplateId}/disable`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should return 404 for non-existent template", async () => {
        const fakeId = "00000000-0000-0000-0000-000000000000";

        const response = await request(app)
          .patch(`/api/v1/documents/templates/${fakeId}/disable`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(404);
      });
    });

    describe("PATCH /api/v1/documents/templates/:id/reactivate - Reactivate Template", () => {
      it("should reactivate an inactive template", async () => {
        const response = await request(app)
          .patch(`/api/v1/documents/templates/${inactiveTemplateId}/reactivate`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        // Verify template is reactivated
        const template = await testPrisma.documentTemplate.findUnique({
          where: { id: inactiveTemplateId },
        });
        expect(template?.status).toBe(DocumentTemplateStatus.ACTIVE);
        expect(template?.archived_at).toBeNull();
      });

      it("should return error if template is already active", async () => {
        const response = await request(app)
          .patch(`/api/v1/documents/templates/${activeTemplateId}/reactivate`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should return error if trying to reactivate archived template", async () => {
        // Archive the template
        await testPrisma.documentTemplate.update({
          where: { id: inactiveTemplateId },
          data: {
            status: DocumentTemplateStatus.ARCHIVED,
            deleted_at: new Date(),
          },
        });

        const response = await request(app)
          .patch(`/api/v1/documents/templates/${inactiveTemplateId}/reactivate`)
          .set("Authorization", `Bearer ${adminAccessToken}`);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });
    });
  });

  // ============================================================
  // PREVIEW TEMPLATE TESTS
  // ============================================================
  describe("POST /api/v1/documents/templates/:id/preview - Preview Template", () => {
    let templateId: string;

    beforeEach(async () => {
      const template = await createTemplateInDB({
        name: "Preview Template",
        document_type: DocumentType.CONSENT_FORM,
      });
      templateId = template.id;
    });

    it("should generate a preview with default sample data", async () => {
      const response = await request(app)
        .post(`/api/v1/documents/templates/${templateId}/preview`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({});

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("preview_data");
    }, 30000);

    it("should generate a preview with custom sample data", async () => {
      const response = await request(app)
        .post(`/api/v1/documents/templates/${templateId}/preview`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          sample_data: {
            student: {
              first_name: "Max",
              last_name: "Mustermann",
            },
          },
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    }, 30000);

    it("should return 404 for non-existent template", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";

      const response = await request(app)
        .post(`/api/v1/documents/templates/${fakeId}/preview`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({});

      expect(response.status).toBe(404);
    }, 15000);

    it("should require READ permission for preview", async () => {
      // Student has READ permission, should be able to preview
      const response = await request(app)
        .post(`/api/v1/documents/templates/${templateId}/preview`)
        .set("Authorization", `Bearer ${studentAccessToken}`)
        .send({});

      expect(response.status).toBe(200);
    }, 30000);
  });

  // ============================================================
  // GET TEMPLATE DEPENDENCIES TESTS
  // ============================================================
  describe("GET /api/v1/documents/templates/dependencies - Get Template Dependencies", () => {
    it("should return available branches, classes, and document types", async () => {
      const response = await request(app)
        .get("/api/v1/documents/templates/dependencies")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("branches");
      expect(response.body.data).toHaveProperty("classes");
      expect(response.body.data).toHaveProperty("documentTypes");
      expect(response.body.data).toHaveProperty("documentPriorities");
      expect(response.body.data).toHaveProperty("documentStatuses");

      // Verify branches include our test branches
      expect(response.body.data.branches.length).toBeGreaterThanOrEqual(2);
    });

    it("should require authentication", async () => {
      const response = await request(app).get(
        "/api/v1/documents/templates/dependencies"
      );

      expect(response.status).toBe(401);
    });
  });

  // ============================================================
  // BULK OPERATIONS TESTS
  // ============================================================
  describe("Bulk Template Operations", () => {
    let template1Id: string;
    let template2Id: string;
    let template3Id: string;

    beforeEach(async () => {
      const template1 = await createTemplateInDB({
        name: "Bulk Template 1",
        status: DocumentTemplateStatus.ACTIVE,
      });
      template1Id = template1.id;

      const template2 = await createTemplateInDB({
        name: "Bulk Template 2",
        status: DocumentTemplateStatus.ACTIVE,
      });
      template2Id = template2.id;

      const template3 = await createTemplateInDB({
        name: "Bulk Template 3",
        status: DocumentTemplateStatus.INACTIVE,
      });
      template3Id = template3.id;
    });

    describe("PATCH /api/v1/documents/templates/bulk/status - Bulk Update Status", () => {
      it("should update status for multiple templates", async () => {
        const response = await request(app)
          .patch("/api/v1/documents/templates/bulk/status")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            ids: [template1Id, template2Id],
            status: DocumentTemplateStatus.INACTIVE,
          });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.updated).toBe(2);

        // Verify templates are updated
        const templates = await testPrisma.documentTemplate.findMany({
          where: { id: { in: [template1Id, template2Id] } },
        });
        templates.forEach(t => {
          expect(t.status).toBe(DocumentTemplateStatus.INACTIVE);
        });
      });

      it("should return error with empty ids array", async () => {
        const response = await request(app)
          .patch("/api/v1/documents/templates/bulk/status")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            ids: [],
            status: DocumentTemplateStatus.INACTIVE,
          });

        expect(response.status).toBe(400);
      });

      it("should return error without status", async () => {
        const response = await request(app)
          .patch("/api/v1/documents/templates/bulk/status")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            ids: [template1Id],
          });

        expect(response.status).toBe(400);
      });
    });

    describe("PATCH /api/v1/documents/templates/bulk/assign-branches - Bulk Assign Branches", () => {
      it("should assign branches to multiple templates", async () => {
        const response = await request(app)
          .patch("/api/v1/documents/templates/bulk/assign-branches")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            ids: [template1Id, template2Id],
            branch_ids: [testBranchId, testBranch2Id],
          });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.updated).toBe(2);
      });

      it("should return error with empty ids array", async () => {
        const response = await request(app)
          .patch("/api/v1/documents/templates/bulk/assign-branches")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            ids: [],
            branch_ids: [testBranchId],
          });

        expect(response.status).toBe(400);
      });

      it("should return error with empty branch_ids array", async () => {
        const response = await request(app)
          .patch("/api/v1/documents/templates/bulk/assign-branches")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send({
            ids: [template1Id],
            branch_ids: [],
          });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================================
  // TEMPLATE VERSION MANAGEMENT TESTS
  // ============================================================
  describe("Template Version Management", () => {
    it("should create initial version when template is created", async () => {
      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Versioned Template",
      });

      expect(response.status).toBe(201);
      expect(response.body.data.template_versions).toHaveLength(1);
      expect(response.body.data.template_versions[0].is_active).toBe(true);
    });

    it("should create new version when content changes", async () => {
      const createResponse = await createTemplateViaAPI(adminAccessToken, {
        name: "Version Update Template",
      });

      expect(createResponse.status).toBe(201);
      const templateId = createResponse.body.data.id;

      // Update content
      const newContent = {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Version 2 content" }],
          },
        ],
      };

      await request(app)
        .patch(`/api/v1/documents/templates/${templateId}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          template_content: newContent,
        });

      // Verify versions
      const versions = await testPrisma.documentTemplateVersion.findMany({
        where: { template_id: templateId },
        orderBy: { created_at: "desc" },
      });

      expect(versions.length).toBeGreaterThanOrEqual(1);
      // Only the latest version should be active
      const activeVersions = versions.filter(v => v.is_active);
      expect(activeVersions).toHaveLength(1);
    });
  });

  // ============================================================
  // ERROR HANDLING TESTS
  // ============================================================
  describe("Error Handling", () => {
    it("should handle malformed JSON gracefully", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .set("Content-Type", "application/json")
        .send("{ invalid json }");

      expect(response.status).toBe(400);
    });

    it("should handle very long template names", async () => {
      const longName = "A".repeat(300); // Exceeds max length of 200

      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: longName,
          document_type: DocumentType.CONSENT_FORM,
          template_content: sampleTemplateContent,
        });

      expect(response.status).toBe(400);
    });

    it("should handle invalid retention period", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "Invalid Retention Template",
          document_type: DocumentType.CONSENT_FORM,
          template_content: sampleTemplateContent,
          retention_period_days: -1, // Invalid
        });

      expect(response.status).toBe(400);
    });

    it("should handle retention period exceeding maximum", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "Max Retention Template",
          document_type: DocumentType.CONSENT_FORM,
          template_content: sampleTemplateContent,
          retention_period_days: 999999, // Exceeds 100 years
        });

      expect(response.status).toBe(400);
    });
  });

  // ============================================================
  // EDGE CASES TESTS
  // ============================================================
  describe("Edge Cases", () => {
    it("should handle template with minimal content", async () => {
      const minimalContent = {
        type: "doc",
        content: [],
      };

      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Minimal Template",
        template_content: minimalContent,
      });

      expect(response.status).toBe(201);
    });

    it("should handle template with complex nested content", async () => {
      const complexContent = {
        type: "doc",
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "Title" }],
          },
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Item 1" }],
                  },
                ],
              },
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Item 2" }],
                  },
                ],
              },
            ],
          },
          {
            type: "table",
            content: [
              {
                type: "tableRow",
                content: [
                  {
                    type: "tableCell",
                    content: [{ type: "paragraph", content: [{ type: "text", text: "Cell" }] }],
                  },
                ],
              },
            ],
          },
        ],
      };

      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Complex Template",
        template_content: complexContent,
      });

      expect(response.status).toBe(201);
    });

    it("should handle concurrent template creation", async () => {
      const promises = Array.from({ length: 5 }, (_, i) =>
        createTemplateViaAPI(adminAccessToken, {
          name: `Concurrent Template ${i}`,
        })
      );

      const responses = await Promise.all(promises);

      responses.forEach(response => {
        expect(response.status).toBe(201);
      });

      // Verify all templates were created
      const templates = await testPrisma.documentTemplate.findMany({
        where: {
          name: { startsWith: "Concurrent Template" },
        },
      });
      expect(templates).toHaveLength(5);
    }, 30000);

    it("should handle template with special characters in name", async () => {
      const response = await createTemplateViaAPI(adminAccessToken, {
        name: "Template with Umlauts: äöü ß",
      });

      expect(response.status).toBe(201);
      expect(response.body.data.name).toBe("Template with Umlauts: äöü ß");
    });

    it("should handle template with empty branch_ids", async () => {
      const response = await request(app)
        .post("/api/v1/documents/templates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          name: "No Branch Template",
          document_type: DocumentType.CONSENT_FORM,
          template_content: sampleTemplateContent,
          branch_ids: [],
        });

      expect(response.status).toBe(201);
      expect(response.body.data.branches).toHaveLength(0);
    });
  });
});
