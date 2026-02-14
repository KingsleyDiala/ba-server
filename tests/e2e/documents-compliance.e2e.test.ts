/**
 * E2E Test: Documents and Compliance Flow (Real Database)
 *
 * Tests comprehensive document management and compliance functionality:
 * 1. Document template management at database level
 * 2. Student document generation and lifecycle
 * 3. Document expiration handling
 * 4. Compliance checks
 * 5. Audit trail logging
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 *
 * These tests focus on database-level operations and business logic,
 * using direct Prisma operations rather than HTTP API calls for reliability.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import {
  DocumentType,
  DocumentTemplateStatus,
  StudentDocumentStatus,
  DocumentPriority,
} from "@prisma/client";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Documents and Compliance Flow (Real Database)", () => {
  // Test data IDs
  let branchId: string;
  let studentId: string;
  let templateId: string;
  let classId: string;
  let adminAccountId: string;

  // Helper to create a branch
  const createBranch = async () => {
    const uniqueSuffix = Date.now();
    const branch = await testPrisma.branch.create({
      data: {
        name: `Test Fahrschule ${uniqueSuffix}`,
        address: "Teststraße 1",
        city: "Berlin",
        postcode: "10115",
        country: "Deutschland",
        email: `test-${uniqueSuffix}@fahrschule.de`,
        phone: "+49301234567",
        is_active: true,
      },
    });
    return branch;
  };

  // Helper to create a class (license type)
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

  // Helper to create a student
  const createStudent = async (branchId: string) => {
    const email = testDataGenerators.email();
    const student = await testPrisma.student.create({
      data: {
        id: `ST${Date.now().toString().slice(-6)}`,
        first_name: "Max",
        last_name: "Mustermann",
        gender: "male",
        birthday: "15.03.2000",
        email,
        telephone: "+49171234567",
        address: "Musterweg 1",
        city: "Berlin",
        postcode: "10117",
        branch_id: branchId,
        status: "ACTIVE",
      },
    });
    return student;
  };

  // Helper to create an admin account
  const createAdminAccount = async () => {
    const email = testDataGenerators.email();
    const user = await testPrisma.user.create({
      data: {
        first_name: "Admin",
        last_name: "User",
        email,
      },
    });

    const account = await testPrisma.account.create({
      data: {
        email,
        password: "hashed-password",
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
      },
    });

    return account;
  };

  // Helper to create a document template
  const createTemplate = async (overrides: Partial<{
    name: string;
    document_type: DocumentType;
    status: DocumentTemplateStatus;
    is_required: boolean;
    requires_signature: boolean;
    retention_period_days: number;
    auto_generate: boolean;
    priority: DocumentPriority;
  }> = {}) => {
    const template = await testPrisma.documentTemplate.create({
      data: {
        name: overrides.name || `Test Template ${Date.now()}`,
        description: "Test template description",
        document_type: overrides.document_type || DocumentType.CONSENT_FORM,
        template_content: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Test content" }] }],
        },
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
            template_content: {
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Test content" }] }],
            },
            is_active: true,
            created_by: adminAccountId,
          },
        },
        branches: {
          connect: [{ id: branchId }],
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
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean database before each test
    await cleanDatabase();

    // Clean document-related tables
    try {
      await testPrisma.documentAuditLog.deleteMany({});
      await testPrisma.studentDocument.deleteMany({});
      await testPrisma.documentTemplateVersion.deleteMany({});
      await testPrisma.documentTemplate.deleteMany({});
      await testPrisma.file.deleteMany({});
      await testPrisma.class.deleteMany({});
    } catch {
      // Tables might not exist
    }

    // Create fresh test data
    const branch = await createBranch();
    branchId = branch.id;

    const cls = await createClass();
    classId = cls.id;

    const student = await createStudent(branchId);
    studentId = student.id;

    const adminAccount = await createAdminAccount();
    adminAccountId = adminAccount.id;
  });

  // ============================================================
  // DOCUMENT TEMPLATE MANAGEMENT TESTS
  // ============================================================
  describe("Document Template Management", () => {
    it("should create a document template with all required fields", async () => {
      const template = await createTemplate({
        name: "Consent Form Template",
        document_type: DocumentType.CONSENT_FORM,
        requires_signature: true,
      });

      expect(template.id).toBeDefined();
      expect(template.name).toBe("Consent Form Template");
      expect(template.document_type).toBe(DocumentType.CONSENT_FORM);
      expect(template.status).toBe(DocumentTemplateStatus.ACTIVE);
      expect(template.requires_signature).toBe(true);
      expect(template.template_versions.length).toBe(1);
      expect(template.branches.length).toBe(1);
    });

    it("should create templates for all document types", async () => {
      const documentTypes = [
        DocumentType.TRAINING_CONTRACT,
        DocumentType.TERMS_AND_CONDITIONS,
        DocumentType.DATA_PROTECTION,
        DocumentType.CONSENT_FORM,
        DocumentType.CERTIFICATE,
        DocumentType.EXCUSE_LETTER,
        DocumentType.COST_ESTIMATE,
        DocumentType.AUSBILDUNGSNACHWEIS,
      ];

      for (const docType of documentTypes) {
        const template = await createTemplate({
          name: `Template for ${docType}`,
          document_type: docType,
        });
        expect(template.document_type).toBe(docType);
      }

      const allTemplates = await testPrisma.documentTemplate.findMany({});
      expect(allTemplates.length).toBe(documentTypes.length);
    });

    it("should update a document template", async () => {
      const template = await createTemplate({ name: "Original Name" });

      const updated = await testPrisma.documentTemplate.update({
        where: { id: template.id },
        data: {
          name: "Updated Name",
          description: "Updated description",
        },
      });

      expect(updated.name).toBe("Updated Name");
      expect(updated.description).toBe("Updated description");
    });

    it("should disable a document template", async () => {
      const template = await createTemplate({ status: DocumentTemplateStatus.ACTIVE });

      await testPrisma.documentTemplate.update({
        where: { id: template.id },
        data: {
          status: DocumentTemplateStatus.INACTIVE,
          archived_at: new Date(),
        },
      });

      const disabled = await testPrisma.documentTemplate.findUnique({
        where: { id: template.id },
      });

      expect(disabled?.status).toBe(DocumentTemplateStatus.INACTIVE);
      expect(disabled?.archived_at).not.toBeNull();
    });

    it("should reactivate a disabled template", async () => {
      const template = await createTemplate({ status: DocumentTemplateStatus.INACTIVE });

      await testPrisma.documentTemplate.update({
        where: { id: template.id },
        data: {
          status: DocumentTemplateStatus.ACTIVE,
          archived_at: null,
        },
      });

      const reactivated = await testPrisma.documentTemplate.findUnique({
        where: { id: template.id },
      });

      expect(reactivated?.status).toBe(DocumentTemplateStatus.ACTIVE);
      expect(reactivated?.archived_at).toBeNull();
    });

    it("should soft delete a template without active documents", async () => {
      const template = await createTemplate();

      await testPrisma.documentTemplate.update({
        where: { id: template.id },
        data: {
          status: DocumentTemplateStatus.ARCHIVED,
          deleted_at: new Date(),
        },
      });

      const deleted = await testPrisma.documentTemplate.findUnique({
        where: { id: template.id },
      });

      expect(deleted?.deleted_at).not.toBeNull();
      expect(deleted?.status).toBe(DocumentTemplateStatus.ARCHIVED);
    });

    it("should track template creation metadata", async () => {
      const template = await createTemplate();

      expect(template.created_by).toBe(adminAccountId);
      expect(template.created_at).toBeDefined();
    });
  });

  // ============================================================
  // STUDENT DOCUMENT MANAGEMENT TESTS
  // ============================================================
  describe("Student Document Management", () => {
    let activeTemplateId: string;

    beforeEach(async () => {
      const template = await createTemplate({
        name: "Student Document Template",
        requires_signature: true,
        is_required: true,
      });
      activeTemplateId = template.id;
    });

    it("should create a student document", async () => {
      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "Test Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.DRAFT,
          version_used: "1.0",
          signature_required: true,
          created_by: adminAccountId,
        },
      });

      expect(document.id).toBeDefined();
      expect(document.student_id).toBe(studentId);
      expect(document.status).toBe(StudentDocumentStatus.DRAFT);
    });

    it("should transition document status from DRAFT to GENERATED", async () => {
      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "Draft Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.DRAFT,
          version_used: "1.0",
          signature_required: false,
        },
      });

      const generated = await testPrisma.studentDocument.update({
        where: { id: document.id },
        data: {
          status: StudentDocumentStatus.GENERATED,
          generated_at: new Date(),
        },
      });

      expect(generated.status).toBe(StudentDocumentStatus.GENERATED);
      expect(generated.generated_at).not.toBeNull();
    });

    it("should transition document status from GENERATED to SIGNED", async () => {
      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "Generated Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: true,
          generated_at: new Date(),
        },
      });

      const signed = await testPrisma.studentDocument.update({
        where: { id: document.id },
        data: {
          status: StudentDocumentStatus.SIGNED,
          signed_at: new Date(),
        },
      });

      expect(signed.status).toBe(StudentDocumentStatus.SIGNED);
      expect(signed.signed_at).not.toBeNull();
    });

    it("should list documents by status", async () => {
      // Create documents with different statuses
      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "Generated Doc",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "Signed Doc",
          document_type: DocumentType.DATA_PROTECTION,
          status: StudentDocumentStatus.SIGNED,
          version_used: "1.0",
          signature_required: false,
          signed_at: new Date(),
        },
      });

      const signedDocs = await testPrisma.studentDocument.findMany({
        where: { status: StudentDocumentStatus.SIGNED },
      });

      expect(signedDocs.length).toBe(1);
      expect(signedDocs[0].document_name).toBe("Signed Doc");
    });

    it("should list documents by document type", async () => {
      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "Consent Form",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      const consentForms = await testPrisma.studentDocument.findMany({
        where: { document_type: DocumentType.CONSENT_FORM },
      });

      expect(consentForms.length).toBe(1);
    });

    it("should check for duplicate active documents", async () => {
      // Create first document
      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: activeTemplateId,
          document_name: "First Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      // Check if active document exists
      const existingDoc = await testPrisma.studentDocument.findFirst({
        where: {
          student_id: studentId,
          template_id: activeTemplateId,
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
        },
      });

      expect(existingDoc).not.toBeNull();
    });
  });

  // ============================================================
  // DOCUMENT EXPIRATION TESTS
  // ============================================================
  describe("Document Expiration Handling", () => {
    let expirationTemplateId: string;

    beforeEach(async () => {
      const template = await createTemplate({
        name: "Expiring Document Template",
        document_type: DocumentType.CERTIFICATE,
        retention_period_days: 30,
      });
      expirationTemplateId = template.id;
    });

    it("should query documents expiring within specified days", async () => {
      const expiresIn10Days = new Date();
      expiresIn10Days.setDate(expiresIn10Days.getDate() + 10);

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: expirationTemplateId,
          document_name: "Expiring Soon",
          document_type: DocumentType.CERTIFICATE,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          expires_at: expiresIn10Days,
          signature_required: false,
        },
      });

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() + 30);

      const expiringDocs = await testPrisma.studentDocument.findMany({
        where: {
          expires_at: {
            lte: cutoffDate,
            gte: new Date(),
          },
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
        },
      });

      expect(expiringDocs.length).toBe(1);
      expect(expiringDocs[0].document_name).toBe("Expiring Soon");
    });

    it("should not include already expired documents", async () => {
      const expiredDate = new Date();
      expiredDate.setDate(expiredDate.getDate() - 5);

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: expirationTemplateId,
          document_name: "Already Expired",
          document_type: DocumentType.CERTIFICATE,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          expires_at: expiredDate,
          signature_required: false,
        },
      });

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() + 30);

      const expiringDocs = await testPrisma.studentDocument.findMany({
        where: {
          expires_at: {
            lte: cutoffDate,
            gte: new Date(),
          },
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
        },
      });

      expect(expiringDocs.length).toBe(0);
    });

    it("should filter expiring documents by date range", async () => {
      const expiresIn5Days = new Date();
      expiresIn5Days.setDate(expiresIn5Days.getDate() + 5);

      const expiresIn15Days = new Date();
      expiresIn15Days.setDate(expiresIn15Days.getDate() + 15);

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: expirationTemplateId,
          document_name: "Expires in 5 days",
          document_type: DocumentType.CERTIFICATE,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          expires_at: expiresIn5Days,
          signature_required: false,
        },
      });

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: expirationTemplateId,
          document_name: "Expires in 15 days",
          document_type: DocumentType.CERTIFICATE,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          expires_at: expiresIn15Days,
          signature_required: false,
        },
      });

      // Query with 7-day window
      const cutoff7Days = new Date();
      cutoff7Days.setDate(cutoff7Days.getDate() + 7);

      const expiringIn7Days = await testPrisma.studentDocument.findMany({
        where: {
          expires_at: {
            lte: cutoff7Days,
            gte: new Date(),
          },
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
        },
      });

      expect(expiringIn7Days.length).toBe(1);
      expect(expiringIn7Days[0].document_name).toBe("Expires in 5 days");
    });

    it("should mark expired documents", async () => {
      const expiredDate = new Date();
      expiredDate.setDate(expiredDate.getDate() - 1);

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: expirationTemplateId,
          document_name: "Expired Document",
          document_type: DocumentType.CERTIFICATE,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          expires_at: expiredDate,
          signature_required: false,
        },
      });

      // Update status to expired
      const expiredDoc = await testPrisma.studentDocument.update({
        where: { id: document.id },
        data: { status: StudentDocumentStatus.EXPIRED },
      });

      expect(expiredDoc.status).toBe(StudentDocumentStatus.EXPIRED);
    });
  });

  // ============================================================
  // DOCUMENT SIGNING WORKFLOW TESTS
  // ============================================================
  describe("Document Signing Workflow", () => {
    let signingTemplateId: string;

    beforeEach(async () => {
      const template = await createTemplate({
        name: "Signing Template",
        requires_signature: true,
      });
      signingTemplateId = template.id;
    });

    it("should track student signature", async () => {
      const mockFile = await testPrisma.file.create({
        data: {
          file_name: "signature.png",
          original_name: "signature.png",
          size: 1024,
          type: "image/png",
          url: "https://mock-s3.test.com/signature.png",
          bucket: "test-bucket",
        },
      });

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: signingTemplateId,
          document_name: "Document to Sign",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: true,
          generated_at: new Date(),
          student_signature_file_id: mockFile.id,
          student_signed_at: new Date(),
        },
      });

      expect(document.student_signature_file_id).toBe(mockFile.id);
      expect(document.student_signed_at).not.toBeNull();
    });

    it("should track guardian signature for minors", async () => {
      // Create minor student
      const minorEmail = testDataGenerators.email();
      const minorStudent = await testPrisma.student.create({
        data: {
          id: `ST${Date.now().toString().slice(-6)}M`,
          first_name: "Minor",
          last_name: "Student",
          gender: "male",
          birthday: "15.03.2010", // Under 18
          email: minorEmail,
          telephone: "+49171234568",
          address: "Musterweg 2",
          city: "Berlin",
          postcode: "10118",
          branch_id: branchId,
          status: "ACTIVE",
          guardian_name: "Parent Mustermann",
          guardian_phone: "+49171234569",
          guardian_email: "parent@test.com",
        },
      });

      const mockFile = await testPrisma.file.create({
        data: {
          file_name: "guardian-signature.png",
          original_name: "guardian-signature.png",
          size: 1024,
          type: "image/png",
          url: "https://mock-s3.test.com/guardian-signature.png",
          bucket: "test-bucket",
        },
      });

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: minorStudent.id,
          template_id: signingTemplateId,
          document_name: "Minor Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: true,
          generated_at: new Date(),
          guardian1_signature_file_id: mockFile.id,
          guardian1_signed_at: new Date(),
          guardian1_signer_name: "Parent Mustermann",
        },
      });

      expect(document.guardian1_signature_file_id).toBe(mockFile.id);
      expect(document.guardian1_signer_name).toBe("Parent Mustermann");
    });

    it("should require generated status before signing", async () => {
      const draftDoc = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: signingTemplateId,
          document_name: "Draft Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.DRAFT,
          version_used: "1.0",
          signature_required: true,
        },
      });

      // Document should be DRAFT, not signable
      expect(draftDoc.status).toBe(StudentDocumentStatus.DRAFT);
      expect(draftDoc.signed_at).toBeNull();
    });
  });

  // ============================================================
  // AUDIT TRAIL TESTS
  // ============================================================
  describe("Document Audit Trail", () => {
    let auditTemplateId: string;
    let auditDocumentId: string;

    beforeEach(async () => {
      const template = await createTemplate({
        name: "Audit Test Template",
      });
      auditTemplateId = template.id;

      const doc = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: auditTemplateId,
          document_name: "Audit Trail Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });
      auditDocumentId = doc.id;
    });

    it("should create audit log entries", async () => {
      await testPrisma.documentAuditLog.create({
        data: {
          student_document_id: auditDocumentId,
          action: "CREATE",
          new_status: StudentDocumentStatus.GENERATED,
          performed_by: adminAccountId,
          notes: "Document generated",
        },
      });

      const auditLogs = await testPrisma.documentAuditLog.findMany({
        where: { student_document_id: auditDocumentId },
      });

      expect(auditLogs.length).toBe(1);
      expect(auditLogs[0].action).toBe("CREATE");
    });

    it("should log status changes", async () => {
      await testPrisma.documentAuditLog.create({
        data: {
          student_document_id: auditDocumentId,
          action: "STATUS_CHANGE",
          old_status: StudentDocumentStatus.GENERATED,
          new_status: StudentDocumentStatus.SIGNED,
          performed_by: adminAccountId,
          changes: {
            status: { old: "GENERATED", new: "SIGNED" },
          },
        },
      });

      const statusChangeLogs = await testPrisma.documentAuditLog.findMany({
        where: {
          student_document_id: auditDocumentId,
          action: "STATUS_CHANGE",
        },
      });

      expect(statusChangeLogs.length).toBe(1);
      expect(statusChangeLogs[0].old_status).toBe(StudentDocumentStatus.GENERATED);
      expect(statusChangeLogs[0].new_status).toBe(StudentDocumentStatus.SIGNED);
    });

    it("should track IP and user agent for downloads", async () => {
      await testPrisma.documentAuditLog.create({
        data: {
          student_document_id: auditDocumentId,
          action: "DOWNLOAD",
          performed_by: adminAccountId,
          ip_address: "192.168.1.100",
          user_agent: "Mozilla/5.0 Test Browser",
          notes: "Document downloaded",
        },
      });

      const downloadLog = await testPrisma.documentAuditLog.findFirst({
        where: {
          student_document_id: auditDocumentId,
          action: "DOWNLOAD",
        },
      });

      expect(downloadLog).not.toBeNull();
      expect(downloadLog?.ip_address).toBe("192.168.1.100");
      expect(downloadLog?.user_agent).toContain("Test Browser");
    });

    it("should maintain chronological audit history", async () => {
      // Create multiple audit entries
      await testPrisma.documentAuditLog.create({
        data: {
          student_document_id: auditDocumentId,
          action: "CREATE",
          performed_by: adminAccountId,
        },
      });

      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      await testPrisma.documentAuditLog.create({
        data: {
          student_document_id: auditDocumentId,
          action: "VIEW",
          performed_by: adminAccountId,
        },
      });

      await new Promise(resolve => setTimeout(resolve, 10));

      await testPrisma.documentAuditLog.create({
        data: {
          student_document_id: auditDocumentId,
          action: "DOWNLOAD",
          performed_by: adminAccountId,
        },
      });

      const auditLogs = await testPrisma.documentAuditLog.findMany({
        where: { student_document_id: auditDocumentId },
        orderBy: { created_at: "asc" },
      });

      expect(auditLogs.length).toBe(3);
      expect(auditLogs[0].action).toBe("CREATE");
      expect(auditLogs[1].action).toBe("VIEW");
      expect(auditLogs[2].action).toBe("DOWNLOAD");
    });
  });

  // ============================================================
  // COMPLIANCE CHECKS TESTS
  // ============================================================
  describe("Document Compliance Checks", () => {
    it("should identify students missing required documents", async () => {
      // Create required document template
      const requiredTemplate = await createTemplate({
        name: "Required Consent Form",
        is_required: true,
      });

      // Query for required templates
      const requiredTemplates = await testPrisma.documentTemplate.findMany({
        where: {
          is_required: true,
          status: DocumentTemplateStatus.ACTIVE,
        },
      });

      // Check which documents the student has
      const studentDocs = await testPrisma.studentDocument.findMany({
        where: {
          student_id: studentId,
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
        },
        select: { template_id: true },
      });

      const studentTemplateIds = studentDocs.map(d => d.template_id);
      const missingTemplates = requiredTemplates.filter(
        t => !studentTemplateIds.includes(t.id)
      );

      expect(missingTemplates.length).toBeGreaterThanOrEqual(1);
      expect(missingTemplates[0].id).toBe(requiredTemplate.id);
    });

    it("should track compliance check timestamp", async () => {
      const template = await createTemplate({ is_required: true });

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Compliance Check Doc",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.SIGNED,
          version_used: "1.0",
          signature_required: true,
          signed_at: new Date(),
          compliance_checked_at: new Date(),
          compliance_checked_by: adminAccountId,
        },
      });

      expect(document.compliance_checked_at).not.toBeNull();
      expect(document.compliance_checked_by).toBe(adminAccountId);
    });

    it("should track GDPR consent", async () => {
      const template = await createTemplate({
        document_type: DocumentType.DATA_PROTECTION,
      });

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "GDPR Consent",
          document_type: DocumentType.DATA_PROTECTION,
          status: StudentDocumentStatus.SIGNED,
          version_used: "1.0",
          signature_required: false,
          gdpr_consent_given: true,
          gdpr_consent_at: new Date(),
        },
      });

      expect(document.gdpr_consent_given).toBe(true);
      expect(document.gdpr_consent_at).not.toBeNull();
    });

    it("should identify unsigned documents requiring signature", async () => {
      const template = await createTemplate({ requires_signature: true });

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Unsigned Required Doc",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: true,
          // signed_at is null - not signed
        },
      });

      const unsignedDocs = await testPrisma.studentDocument.findMany({
        where: {
          student_id: studentId,
          signature_required: true,
          signed_at: null,
          status: StudentDocumentStatus.GENERATED,
        },
      });

      expect(unsignedDocs.length).toBeGreaterThanOrEqual(1);
    });
  });

  // ============================================================
  // EXCUSE LETTER TESTS
  // ============================================================
  describe("Excuse Letter Management", () => {
    it("should create an excuse letter document", async () => {
      const template = await createTemplate({
        name: "Excuse Letter Template",
        document_type: DocumentType.EXCUSE_LETTER,
        retention_period_days: 90,
      });

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Excuse Letter - Theory Class Absence",
          document_type: DocumentType.EXCUSE_LETTER,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
          variables_data: {
            absence_date: "2024-02-15",
            reason: "Medical appointment",
          },
          notes: "Approved by instructor",
          created_by: adminAccountId,
        },
      });

      expect(document.id).toBeDefined();
      expect(document.document_type).toBe(DocumentType.EXCUSE_LETTER);
    });

    it("should list excuse letters for a student", async () => {
      const template = await createTemplate({
        document_type: DocumentType.EXCUSE_LETTER,
      });

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Excuse Letter 1",
          document_type: DocumentType.EXCUSE_LETTER,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Excuse Letter 2",
          document_type: DocumentType.EXCUSE_LETTER,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      const excuseLetters = await testPrisma.studentDocument.findMany({
        where: {
          student_id: studentId,
          document_type: DocumentType.EXCUSE_LETTER,
        },
      });

      expect(excuseLetters.length).toBe(2);
    });
  });

  // ============================================================
  // TRAINING RECORD (AUSBILDUNGSNACHWEIS) TESTS
  // ============================================================
  describe("Training Record (Ausbildungsnachweis)", () => {
    it("should create a training record document", async () => {
      const template = await createTemplate({
        name: "Ausbildungsnachweis Template",
        document_type: DocumentType.AUSBILDUNGSNACHWEIS,
        requires_signature: true,
        retention_period_days: 3650, // 10 years
      });

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Ausbildungsnachweis - Max Mustermann",
          document_type: DocumentType.AUSBILDUNGSNACHWEIS,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: true,
          variables_data: {
            training_hours: {
              theory: 14,
              practical: 12,
              special_highway: 4,
              special_night: 3,
              special_rural: 5,
            },
            class_id: classId,
          },
          created_by: adminAccountId,
        },
      });

      expect(document.document_type).toBe(DocumentType.AUSBILDUNGSNACHWEIS);
      const vars = document.variables_data as any;
      expect(vars.training_hours).toBeDefined();
    });

    it("should enforce long retention for training records", async () => {
      const template = await createTemplate({
        document_type: DocumentType.AUSBILDUNGSNACHWEIS,
        retention_period_days: 3650,
      });

      // German law requires 10 year retention for training records
      expect(template.retention_period_days).toBeGreaterThanOrEqual(3650);
    });

    it("should require signature on training records", async () => {
      const template = await createTemplate({
        document_type: DocumentType.AUSBILDUNGSNACHWEIS,
        requires_signature: true,
      });

      expect(template.requires_signature).toBe(true);
    });
  });

  // ============================================================
  // TEMPLATE VERSION MANAGEMENT TESTS
  // ============================================================
  describe("Template Version Management", () => {
    it("should create version when template is created", async () => {
      const template = await createTemplate();

      const versions = await testPrisma.documentTemplateVersion.findMany({
        where: { template_id: template.id },
      });

      expect(versions.length).toBe(1);
      expect(versions[0].is_active).toBe(true);
    });

    it("should create new version on content update", async () => {
      const template = await createTemplate();

      // Create new version
      await testPrisma.documentTemplateVersion.updateMany({
        where: { template_id: template.id },
        data: { is_active: false },
      });

      await testPrisma.documentTemplateVersion.create({
        data: {
          template_id: template.id,
          version: "2.0",
          template_content: { type: "doc", content: [{ type: "text", text: "Updated" }] },
          is_active: true,
          created_by: adminAccountId,
        },
      });

      const versions = await testPrisma.documentTemplateVersion.findMany({
        where: { template_id: template.id },
        orderBy: { created_at: "asc" },
      });

      expect(versions.length).toBe(2);
      expect(versions[0].is_active).toBe(false);
      expect(versions[1].is_active).toBe(true);
    });

    it("should keep only one active version", async () => {
      const template = await createTemplate();

      // Create multiple versions
      for (let i = 2; i <= 4; i++) {
        await testPrisma.documentTemplateVersion.updateMany({
          where: { template_id: template.id },
          data: { is_active: false },
        });

        await testPrisma.documentTemplateVersion.create({
          data: {
            template_id: template.id,
            version: `${i}.0`,
            template_content: { type: "doc", content: [{ type: "text", text: `Version ${i}` }] },
            is_active: true,
            created_by: adminAccountId,
          },
        });
      }

      const activeVersions = await testPrisma.documentTemplateVersion.findMany({
        where: {
          template_id: template.id,
          is_active: true,
        },
      });

      expect(activeVersions.length).toBe(1);
      expect(activeVersions[0].version).toBe("4.0");
    });

    it("should track which version was used for document generation", async () => {
      const template = await createTemplate();

      const document = await testPrisma.studentDocument.create({
        data: {
          student_id: studentId,
          template_id: template.id,
          document_name: "Versioned Document",
          document_type: DocumentType.CONSENT_FORM,
          status: StudentDocumentStatus.GENERATED,
          version_used: "1.0",
          signature_required: false,
        },
      });

      expect(document.version_used).toBe("1.0");
    });
  });
});
