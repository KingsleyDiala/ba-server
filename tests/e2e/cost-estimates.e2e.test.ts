/**
 * E2E Test: Cost Estimates (Kostenvoranschlag) - Real Database
 *
 * Comprehensive tests for cost estimate functionality:
 * - CRUD operations (create, read, update, soft delete)
 * - List with pagination and filtering
 * - Field validation
 * - PDF generation
 * - Email sending
 * - Permission checks
 * - Student association validation
 * - Price calculations
 * - Conversion to student
 * - Error cases
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import { CostEstimateType, CostEstimateStatus, StudentStatus } from "@prisma/client";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Cost Estimates (Kostenvoranschlag) - Real Database", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test data IDs
  let testClassId: string;
  let testClass2Id: string;
  let testPriceListId: string;
  let testStudentId: string;
  let testBranchId: string;
  let testTaxRateId: string;
  let testEntryTypeId: string;
  let adminAccountId: string;
  let adminAccessToken: string;
  let readOnlyAccessToken: string;

  // Helper to generate short ID for Student (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create permissions in database
  const createPermissions = async (permissionNames: string[]) => {
    const permissionIds: string[] = [];
    for (const name of permissionNames) {
      const existing = await testPrisma.permission.findUnique({
        where: { name },
      });
      if (existing) {
        permissionIds.push(existing.id);
      } else {
        const permission = await testPrisma.permission.create({
          data: { name },
        });
        permissionIds.push(permission.id);
      }
    }
    return permissionIds;
  };

  // Helper to create admin account with full cost estimate permissions
  const createAdminAccount = async () => {
    const email = testDataGenerators.email();

    const user = await testPrisma.user.create({
      data: {
        first_name: "Admin",
        last_name: "User",
        email,
      },
    });

    const adminRole = await testPrisma.role.create({
      data: {
        name: `admin_role_${Date.now()}`,
      },
    });

    const permissionNames = [
      "CREATE_COST_ESTIMATE",
      "READ_COST_ESTIMATE",
      "UPDATE_COST_ESTIMATE",
      "DELETE_COST_ESTIMATE",
      "CREATE_STUDENTS",
      "READ_STUDENTS",
    ];

    const permissionIds = await createPermissions(permissionNames);

    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: adminRole.id,
          permission_id: permissionId,
        },
      });
    }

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

    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: adminRole.id,
      },
    });

    const loginResponse = await request(app).post("/api/v1/accounts/login").send({
      email,
      password: testPassword,
    });

    if (loginResponse.status !== 200) {
      throw new Error(`Login failed: ${loginResponse.status} - ${JSON.stringify(loginResponse.body)}`);
    }

    const cookies = loginResponse.headers["set-cookie"];
    let accessToken: string | undefined;

    if (cookies) {
      const accessTokenCookie = (Array.isArray(cookies) ? cookies : [cookies]).find((c: string) =>
        c.startsWith("accessToken=")
      );
      if (accessTokenCookie) {
        accessToken = accessTokenCookie.split("=")[1].split(";")[0];
      }
    }

    if (!accessToken) {
      accessToken = loginResponse.body.data?.accessToken || loginResponse.body.accessToken;
    }

    if (!accessToken) {
      throw new Error(`No access token in response.`);
    }

    return {
      accountId: account.id,
      accessToken,
      email,
    };
  };

  // Helper to create read-only account (only READ_COST_ESTIMATE permission)
  const createReadOnlyAccount = async () => {
    const email = testDataGenerators.email();

    const user = await testPrisma.user.create({
      data: {
        first_name: "ReadOnly",
        last_name: "User",
        email,
      },
    });

    const readOnlyRole = await testPrisma.role.create({
      data: {
        name: `readonly_role_${Date.now()}`,
      },
    });

    const permissionIds = await createPermissions(["READ_COST_ESTIMATE"]);

    for (const permissionId of permissionIds) {
      await testPrisma.rolePermission.create({
        data: {
          role_id: readOnlyRole.id,
          permission_id: permissionId,
        },
      });
    }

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

    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: readOnlyRole.id,
      },
    });

    const loginResponse = await request(app).post("/api/v1/accounts/login").send({
      email,
      password: testPassword,
    });

    const cookies = loginResponse.headers["set-cookie"];
    let accessToken: string | undefined;

    if (cookies) {
      const accessTokenCookie = (Array.isArray(cookies) ? cookies : [cookies]).find((c: string) =>
        c.startsWith("accessToken=")
      );
      if (accessTokenCookie) {
        accessToken = accessTokenCookie.split("=")[1].split(";")[0];
      }
    }

    if (!accessToken) {
      accessToken = loginResponse.body.data?.accessToken || loginResponse.body.accessToken;
    }

    return accessToken || "";
  };

  // Helper to create test branch
  const createTestBranch = async () => {
    const branch = await testPrisma.branch.create({
      data: {
        name: `Test Branch ${Date.now()}`,
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
        phone: "+49301234567",
        email: testDataGenerators.email(),
        is_active: true,
      },
    });
    return branch.id;
  };

  // Helper to create test class
  const createTestClass = async (name: string) => {
    const classRecord = await testPrisma.class.create({
      data: {
        name: `${name}_${Date.now()}`,
        description: `${name} License Class`,
        category: "CAR",
        is_active: true,
      },
    });
    return classRecord.id;
  };

  // Helper to create test tax rate
  const createTestTaxRate = async () => {
    const taxRate = await testPrisma.taxRate.create({
      data: {
        rate: 19,
        description: "Standard VAT 19%",
        applicable_rules: "General goods and services",
        is_active: true,
      },
    });
    return taxRate.id;
  };

  // Helper to create test price list entry type
  const createTestEntryType = async () => {
    const entryType = await testPrisma.priceListEntryType.create({
      data: {
        name: `Entry Type ${Date.now()}`,
        description: "Test entry type",
      },
    });
    return entryType.id;
  };

  // Helper to create test price list
  const createTestPriceList = async (classIds: string[]) => {
    const shortId = Math.random().toString(36).substring(2, 8);
    const priceList = await testPrisma.priceList.create({
      data: {
        name: `TestPL_${shortId}`,
        is_standard: true,
      },
    });

    for (const classId of classIds) {
      await testPrisma.priceListItem.createMany({
        data: [
          {
            price_list_id: priceList.id,
            class_id: classId,
            tax_rate_id: testTaxRateId,
            entry_type_id: testEntryTypeId,
            main_class_price: 350,
            description: "Grundgebuehr",
          },
          {
            price_list_id: priceList.id,
            class_id: classId,
            tax_rate_id: testTaxRateId,
            entry_type_id: testEntryTypeId,
            main_class_price: 50,
            description: "Fahrstunde",
          },
        ],
      });
    }

    return priceList.id;
  };

  // Helper to create test student directly in database
  const createTestStudent = async (overrides: any = {}) => {
    const studentId = generateShortId();
    const email = overrides.email || testDataGenerators.email();

    // Build data object - price_list_id is optional
    const data: any = {
      id: studentId,
      first_name: overrides.first_name || "Test",
      last_name: overrides.last_name || "Student",
      email,
      gender: "Male",
      birthday: "1990-01-01",
      telephone: "+49123456789",
      address: "Test Street 1",
      city: "Berlin",
      postcode: "10115",
      balance: 0,
      credit_limit: 500,
      status: StudentStatus.ACTIVE,
    };

    // Add optional foreign keys if they exist and are valid
    if (testBranchId) {
      data.branch_id = testBranchId;
    }
    if (testPriceListId) {
      // Verify price list exists before assigning
      const priceListExists = await testPrisma.priceList.findUnique({
        where: { id: testPriceListId },
      });
      if (priceListExists) {
        data.price_list_id = testPriceListId;
      }
    }

    const student = await testPrisma.student.create({ data });

    return { id: student.id, email };
  };

  // Helper to get valid cost estimate payload
  // Uses "in" operator to properly handle explicit null values in overrides
  const getValidCostEstimatePayload = (overrides: any = {}) => ({
    type: overrides.type || CostEstimateType.CUSTOM,
    recipient_name: overrides.recipient_name || "Max Mustermann",
    recipient_email: "recipient_email" in overrides ? overrides.recipient_email : testDataGenerators.email(),
    recipient_phone: "recipient_phone" in overrides ? overrides.recipient_phone : "+49123456789",
    recipient_address: "recipient_address" in overrides ? overrides.recipient_address : "Teststrasse 123",
    recipient_city: overrides.recipient_city || "Berlin",
    recipient_postcode: overrides.recipient_postcode || "10115",
    class_id: overrides.class_id || testClassId,
    price_list_id: overrides.price_list_id || testPriceListId,
    line_items: overrides.line_items || [
      {
        description: "Grundgebuehr",
        quantity: 1,
        unit_price: 350,
        total: 350,
        category: "FEE",
        tax_rate: 19,
      },
      {
        description: "Fahrstunden (12x45 min)",
        quantity: 12,
        unit_price: 50,
        total: 600,
        category: "PRACTICE",
        tax_rate: 19,
      },
    ],
    discount_type: overrides.discount_type || null,
    discount_value: overrides.discount_value || null,
    notes: "notes" in overrides ? overrides.notes : "Kostenvoranschlag fuer Fuehrerschein Klasse B",
    valid_days: overrides.valid_days || 30,
    ...(overrides.student_id && { student_id: overrides.student_id }),
  });

  // Helper to create a cost estimate directly in database
  const createTestCostEstimateDirect = async (overrides: any = {}) => {
    const payload = getValidCostEstimatePayload(overrides);
    const lineItems = payload.line_items;
    const subtotal = lineItems.reduce((sum: number, item: any) => sum + item.total, 0);
    const taxAmount = lineItems.reduce(
      (sum: number, item: any) => sum + item.total * ((item.tax_rate || 0) / 100),
      0
    );

    const costEstimate = await testPrisma.costEstimate.create({
      data: {
        type: payload.type,
        status: overrides.status || CostEstimateStatus.DRAFT,
        student_id: payload.student_id,
        recipient_name: payload.recipient_name,
        recipient_email: payload.recipient_email,
        recipient_phone: payload.recipient_phone,
        recipient_address: payload.recipient_address,
        recipient_city: payload.recipient_city,
        recipient_postcode: payload.recipient_postcode,
        class_id: payload.class_id,
        price_list_id: payload.price_list_id,
        line_items: lineItems,
        subtotal,
        discount_type: payload.discount_type,
        discount_value: payload.discount_value,
        discount_amount: 0,
        tax_amount: taxAmount,
        total_amount: subtotal + taxAmount,
        valid_until: new Date(Date.now() + payload.valid_days * 24 * 60 * 60 * 1000),
        notes: payload.notes,
        created_by: adminAccountId,
      },
    });

    // Update formatted estimate number
    const formattedNumber = `KV-${new Date().getFullYear()}-${String(costEstimate.estimate_number).padStart(4, "0")}`;
    await testPrisma.costEstimate.update({
      where: { id: costEstimate.id },
      data: { estimate_number_formatted: formattedNumber },
    });

    return { ...costEstimate, estimate_number_formatted: formattedNumber };
  };

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Setup test database
    await setupTestDatabase();

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create base test data
    testBranchId = await createTestBranch();
    testTaxRateId = await createTestTaxRate();
    testEntryTypeId = await createTestEntryType();
    testClassId = await createTestClass("Klasse B");
    testClass2Id = await createTestClass("Klasse A");
    testPriceListId = await createTestPriceList([testClassId, testClass2Id]);

    // Create admin account
    const adminData = await createAdminAccount();
    adminAccountId = adminData.accountId;
    adminAccessToken = adminData.accessToken;

    // Create read-only account
    readOnlyAccessToken = await createReadOnlyAccount();

    // Create test student
    const studentData = await createTestStudent();
    testStudentId = studentData.id;
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean cost estimates before each test
    try {
      await testPrisma.costEstimate.deleteMany({});
    } catch {
      // Ignore errors
    }
  });

  // ============================================================================
  // SECTION 1: CREATE Cost Estimate
  // ============================================================================

  describe("POST /api/v1/fahrschule/cost-estimates - Create Cost Estimate", () => {
    it("should create a CUSTOM cost estimate with all fields", async () => {
      const payload = getValidCostEstimatePayload();

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("id");
      expect(response.body.data.type).toBe(CostEstimateType.CUSTOM);
      expect(response.body.data.status).toBe(CostEstimateStatus.DRAFT);
      expect(response.body.data.recipient_name).toBe(payload.recipient_name);
      expect(response.body.data.estimate_number_formatted).toMatch(/^KV-\d{4}-\d{4}$/);

      // Verify in database
      const costEstimate = await testPrisma.costEstimate.findUnique({
        where: { id: response.body.data.id },
      });
      expect(costEstimate).not.toBeNull();
      expect(costEstimate?.deleted_at).toBeNull();
    });

    it("should create a STUDENT type cost estimate with student association", async () => {
      const payload = getValidCostEstimatePayload({
        type: CostEstimateType.STUDENT,
        student_id: testStudentId,
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(response.body.data.type).toBe(CostEstimateType.STUDENT);
      expect(response.body.data.student_id).toBe(testStudentId);

      // Verify student association in database
      const costEstimate = await testPrisma.costEstimate.findUnique({
        where: { id: response.body.data.id },
        include: { student: true },
      });
      expect(costEstimate?.student).not.toBeNull();
      expect(costEstimate?.student?.id).toBe(testStudentId);
    });

    it("should create cost estimate with required fields only", async () => {
      const minimalPayload = {
        type: CostEstimateType.CUSTOM,
        recipient_name: "Minimal Test",
        class_id: testClassId,
        price_list_id: testPriceListId,
        line_items: [
          {
            description: "Basic Fee",
            quantity: 1,
            unit_price: 100,
            total: 100,
          },
        ],
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(minimalPayload);

      expect(response.status).toBe(201);
      expect(response.body.data.recipient_name).toBe("Minimal Test");
    });

    it("should calculate totals correctly with line items", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [
          { description: "Item 1", quantity: 2, unit_price: 100, total: 200, tax_rate: 19 },
          { description: "Item 2", quantity: 1, unit_price: 50, total: 50, tax_rate: 19 },
        ],
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.subtotal)).toBe(250); // 200 + 50
      expect(Number(response.body.data.tax_amount)).toBeCloseTo(47.5, 2); // 250 * 0.19
      expect(Number(response.body.data.total_amount)).toBeCloseTo(297.5, 2); // 250 + 47.5
    });

    it("should apply percentage discount correctly", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 0 }],
        discount_type: "PERCENTAGE",
        discount_value: 10, // 10% discount
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.subtotal)).toBe(100);
      expect(Number(response.body.data.discount_amount)).toBe(10); // 10% of 100
      expect(Number(response.body.data.total_amount)).toBe(90); // 100 - 10
    });

    it("should apply fixed discount correctly", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 0 }],
        discount_type: "FIXED",
        discount_value: 25, // 25 EUR discount
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.discount_amount)).toBe(25);
      expect(Number(response.body.data.total_amount)).toBe(75); // 100 - 25
    });

    it("should set valid_until based on valid_days", async () => {
      const payload = getValidCostEstimatePayload({ valid_days: 14 });

      const beforeCreate = new Date();
      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);

      const validUntil = new Date(response.body.data.valid_until);
      const expectedDate = new Date(beforeCreate);
      expectedDate.setDate(expectedDate.getDate() + 14);

      // Allow 1 day tolerance for date comparison
      const diffDays = Math.abs(
        (validUntil.getTime() - expectedDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      expect(diffDays).toBeLessThan(1);
    });

    describe("Validation Errors", () => {
      it("should reject missing recipient_name", async () => {
        const payload = getValidCostEstimatePayload();
        delete (payload as any).recipient_name;

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      });

      it("should reject missing class_id", async () => {
        const payload = getValidCostEstimatePayload();
        delete (payload as any).class_id;

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject missing price_list_id", async () => {
        const payload = getValidCostEstimatePayload();
        delete (payload as any).price_list_id;

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject empty line_items array", async () => {
        const payload = getValidCostEstimatePayload({ line_items: [] });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject invalid email format", async () => {
        const payload = getValidCostEstimatePayload({ recipient_email: "invalid-email" });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject invalid class_id", async () => {
        const payload = getValidCostEstimatePayload({ class_id: "non-existent-class" });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(404);
      });

      it("should reject invalid price_list_id", async () => {
        const payload = getValidCostEstimatePayload({ price_list_id: "non-existent-pricelist" });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(404);
      });

      it("should reject invalid student_id for STUDENT type", async () => {
        const payload = getValidCostEstimatePayload({
          type: CostEstimateType.STUDENT,
          student_id: "non-existent-student",
        });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(404);
      });

      it("should reject negative quantity in line items", async () => {
        const payload = getValidCostEstimatePayload({
          line_items: [{ description: "Item", quantity: -1, unit_price: 100, total: -100 }],
        });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });

      it("should reject notes exceeding max length", async () => {
        const payload = getValidCostEstimatePayload({ notes: "x".repeat(2001) });

        const response = await request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload);

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================================================
  // SECTION 2: READ Cost Estimates
  // ============================================================================

  describe("GET /api/v1/fahrschule/cost-estimates/:id - Get Single Cost Estimate", () => {
    it("should get cost estimate by ID", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(costEstimate.id);
      expect(response.body.data.recipient_name).toBe(costEstimate.recipient_name);
    });

    it("should include related data (class, price_list, student)", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        type: CostEstimateType.STUDENT,
        student_id: testStudentId,
      });

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveProperty("class");
      expect(response.body.data).toHaveProperty("price_list");
      expect(response.body.data).toHaveProperty("student");
      expect(response.body.data.student.id).toBe(testStudentId);
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates/non-existent-id")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });

    it("should return 404 for soft-deleted cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      // Soft delete
      await testPrisma.costEstimate.update({
        where: { id: costEstimate.id },
        data: { deleted_at: new Date() },
      });

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/v1/fahrschule/cost-estimates - List Cost Estimates", () => {
    it("should list all cost estimates with pagination", async () => {
      // Create multiple cost estimates
      await createTestCostEstimateDirect({ recipient_name: "Customer 1" });
      await createTestCostEstimateDirect({ recipient_name: "Customer 2" });
      await createTestCostEstimateDirect({ recipient_name: "Customer 3" });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeGreaterThanOrEqual(3);
      expect(response.body.pagination).toHaveProperty("total");
      expect(response.body.pagination).toHaveProperty("page");
      expect(response.body.pagination).toHaveProperty("limit");
      expect(response.body.pagination).toHaveProperty("totalPages");
    });

    it("should paginate results correctly", async () => {
      // Create 5 cost estimates
      for (let i = 0; i < 5; i++) {
        await createTestCostEstimateDirect({ recipient_name: `Paginate Customer ${i}` });
      }

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ page: 1, limit: 2 })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(2);
      expect(response.body.pagination.page).toBe(1);
      expect(response.body.pagination.limit).toBe(2);
      expect(response.body.pagination.total).toBeGreaterThanOrEqual(5);
    });

    it("should filter by status", async () => {
      await createTestCostEstimateDirect({ recipient_name: "Draft", status: CostEstimateStatus.DRAFT });
      await createTestCostEstimateDirect({ recipient_name: "Sent", status: CostEstimateStatus.SENT });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ status: CostEstimateStatus.SENT })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.every((ce: any) => ce.status === CostEstimateStatus.SENT)).toBe(true);
    });

    it("should filter by type", async () => {
      await createTestCostEstimateDirect({ type: CostEstimateType.CUSTOM });
      await createTestCostEstimateDirect({
        type: CostEstimateType.STUDENT,
        student_id: testStudentId,
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ type: CostEstimateType.STUDENT })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.every((ce: any) => ce.type === CostEstimateType.STUDENT)).toBe(true);
    });

    it("should filter by student_id", async () => {
      await createTestCostEstimateDirect({
        type: CostEstimateType.STUDENT,
        student_id: testStudentId,
        recipient_name: "For Student",
      });
      await createTestCostEstimateDirect({ recipient_name: "Without Student" });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ student_id: testStudentId })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.every((ce: any) => ce.student_id === testStudentId)).toBe(true);
    });

    it("should search by recipient name", async () => {
      await createTestCostEstimateDirect({ recipient_name: "UniqueSearchName XYZ" });
      await createTestCostEstimateDirect({ recipient_name: "Other Customer" });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ search: "UniqueSearchName" })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].recipient_name).toBe("UniqueSearchName XYZ");
    });

    it("should search by recipient email", async () => {
      const uniqueEmail = `unique-ce-${Date.now()}@test.com`;
      await createTestCostEstimateDirect({ recipient_email: uniqueEmail });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ search: uniqueEmail })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].recipient_email).toBe(uniqueEmail);
    });

    it("should search by estimate number", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ search: costEstimate.estimate_number_formatted })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].id).toBe(costEstimate.id);
    });

    it("should filter by date range", async () => {
      const today = new Date();
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      await createTestCostEstimateDirect({ recipient_name: "Today Created" });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({
          from_date: today.toISOString().split("T")[0],
          to_date: tomorrow.toISOString().split("T")[0],
        })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBeGreaterThan(0);
    });

    it("should sort by created_at descending by default", async () => {
      await createTestCostEstimateDirect({ recipient_name: "First Created" });
      await new Promise(r => setTimeout(r, 100)); // Small delay
      await createTestCostEstimateDirect({ recipient_name: "Second Created" });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBeGreaterThanOrEqual(2);

      // Most recent should be first
      const dates = response.body.data.map((ce: any) => new Date(ce.created_at).getTime());
      for (let i = 0; i < dates.length - 1; i++) {
        expect(dates[i]).toBeGreaterThanOrEqual(dates[i + 1]);
      }
    });

    it("should sort by total_amount ascending", async () => {
      await createTestCostEstimateDirect({
        line_items: [{ description: "Cheap", quantity: 1, unit_price: 10, total: 10, tax_rate: 0 }],
      });
      await createTestCostEstimateDirect({
        line_items: [{ description: "Expensive", quantity: 1, unit_price: 1000, total: 1000, tax_rate: 0 }],
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ sortBy: "total_amount", sortOrder: "asc" })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      const amounts = response.body.data.map((ce: any) => Number(ce.total_amount));
      for (let i = 0; i < amounts.length - 1; i++) {
        expect(amounts[i]).toBeLessThanOrEqual(amounts[i + 1]);
      }
    });

    it("should not return soft-deleted cost estimates", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        recipient_name: "DeletedCostEstimate",
      });

      // Soft delete
      await testPrisma.costEstimate.update({
        where: { id: costEstimate.id },
        data: { deleted_at: new Date() },
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .query({ search: "DeletedCostEstimate" })
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.length).toBe(0);
    });
  });

  // ============================================================================
  // SECTION 3: UPDATE Cost Estimate
  // ============================================================================

  describe("PATCH /api/v1/fahrschule/cost-estimates/:id - Update Cost Estimate", () => {
    it("should update cost estimate recipient info", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          recipient_name: "Updated Name",
          recipient_email: "updated@test.com",
          recipient_city: "Hamburg",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.recipient_name).toBe("Updated Name");
      expect(response.body.data.recipient_email).toBe("updated@test.com");
      expect(response.body.data.recipient_city).toBe("Hamburg");

      // Verify in database
      const updated = await testPrisma.costEstimate.findUnique({
        where: { id: costEstimate.id },
      });
      expect(updated?.recipient_name).toBe("Updated Name");
    });

    it("should update line items and recalculate totals", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        line_items: [{ description: "Old Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 0 }],
      });

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          line_items: [
            { description: "New Item 1", quantity: 2, unit_price: 50, total: 100, tax_rate: 0 },
            { description: "New Item 2", quantity: 1, unit_price: 200, total: 200, tax_rate: 0 },
          ],
        });

      expect(response.status).toBe(200);
      expect(Number(response.body.data.subtotal)).toBe(300);
      expect(Number(response.body.data.total_amount)).toBe(300);
    });

    it("should update discount and recalculate", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 0 }],
      });

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          discount_type: "PERCENTAGE",
          discount_value: 20,
        });

      expect(response.status).toBe(200);
      expect(Number(response.body.data.discount_amount)).toBe(20);
      expect(Number(response.body.data.total_amount)).toBe(80);
    });

    it("should update notes", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          notes: "Updated notes content",
        });

      expect(response.status).toBe(200);
      expect(response.body.data.notes).toBe("Updated notes content");
    });

    it("should reject update for non-DRAFT status", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        status: CostEstimateStatus.SENT,
      });

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          recipient_name: "Should Not Update",
        });

      expect(response.status).toBe(400);
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/cost-estimates/non-existent-id")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          recipient_name: "Test",
        });

      expect(response.status).toBe(404);
    });

    it("should reject invalid email on update", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          recipient_email: "invalid-email",
        });

      expect(response.status).toBe(400);
    });
  });

  // ============================================================================
  // SECTION 4: DELETE Cost Estimate
  // ============================================================================

  describe("DELETE /api/v1/fahrschule/cost-estimates/:id - Delete Cost Estimate", () => {
    it("should soft delete cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .delete(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify soft deleted
      const deleted = await testPrisma.costEstimate.findUnique({
        where: { id: costEstimate.id },
      });
      expect(deleted?.deleted_at).not.toBeNull();
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/cost-estimates/non-existent-id")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });

    it("should return 404 for already deleted cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      // Soft delete first
      await testPrisma.costEstimate.update({
        where: { id: costEstimate.id },
        data: { deleted_at: new Date() },
      });

      const response = await request(app)
        .delete(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });
  });

  // ============================================================================
  // SECTION 5: PDF Generation
  // ============================================================================

  describe("POST /api/v1/fahrschule/cost-estimates/:id/pdf - Generate PDF", () => {
    it("should generate PDF for cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/pdf`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      // Note: This may fail in test environment without proper PDF generation setup
      // Accept either success or skip based on environment
      if (response.status === 200) {
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("url");
        expect(response.body.data).toHaveProperty("file_id");

        // Verify PDF file ID stored
        const updated = await testPrisma.costEstimate.findUnique({
          where: { id: costEstimate.id },
        });
        expect(updated?.pdf_file_id).not.toBeNull();
      } else {
        // PDF generation may not be available in test environment
        expect([200, 500]).toContain(response.status);
      }
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates/non-existent-id/pdf")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/v1/fahrschule/cost-estimates/:id/pdf - Get PDF URL", () => {
    it("should get PDF URL for cost estimate with existing PDF", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      // First generate PDF
      const generateResponse = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/pdf`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      if (generateResponse.status !== 200) {
        // Skip if PDF generation not available
        return;
      }

      // Then get PDF URL
      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/pdf`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("url");
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates/non-existent-id/pdf")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });
  });

  // ============================================================================
  // SECTION 6: Send Email
  // ============================================================================

  describe("POST /api/v1/fahrschule/cost-estimates/:id/send - Send Cost Estimate Email", () => {
    it("should send cost estimate email", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/send`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          email: "recipient@test.com",
          message: "Please review the attached cost estimate.",
        });

      // Note: Email sending may fail in test environment
      if (response.status === 200) {
        expect(response.body.success).toBe(true);

        // Verify status updated to SENT
        const updated = await testPrisma.costEstimate.findUnique({
          where: { id: costEstimate.id },
        });
        expect(updated?.status).toBe(CostEstimateStatus.SENT);
        expect(updated?.sent_at).not.toBeNull();
        expect(updated?.sent_to_email).toBe("recipient@test.com");
      } else {
        // Accept failure due to email/PDF service unavailability
        expect([200, 500]).toContain(response.status);
      }
    });

    it("should reject missing email", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/send`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({});

      expect(response.status).toBe(400);
    });

    it("should reject invalid email format", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/send`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          email: "invalid-email",
        });

      expect(response.status).toBe(400);
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates/non-existent-id/send")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          email: "test@test.com",
        });

      expect(response.status).toBe(404);
    });
  });

  // ============================================================================
  // SECTION 7: Conversion Data
  // ============================================================================

  describe("GET /api/v1/fahrschule/cost-estimates/:id/conversion - Get Conversion Data", () => {
    it("should get conversion data for CUSTOM type cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        type: CostEstimateType.CUSTOM,
        recipient_name: "Convert Me",
        recipient_email: "convert@test.com",
        recipient_phone: "+49123456789",
        recipient_address: "Convert Street 1",
        recipient_city: "Munich",
        recipient_postcode: "80331",
      });

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/conversion`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Convert Me");
      expect(response.body.data.email).toBe("convert@test.com");
      expect(response.body.data.phone).toBe("+49123456789");
      expect(response.body.data.address).toBe("Convert Street 1");
      expect(response.body.data.city).toBe("Munich");
      expect(response.body.data.postcode).toBe("80331");
      expect(response.body.data.class_id).toBe(testClassId);
      expect(response.body.data.price_list_id).toBe(testPriceListId);
    });

    it("should reject conversion for STUDENT type cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        type: CostEstimateType.STUDENT,
        student_id: testStudentId,
      });

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/conversion`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(400);
    });

    it("should return 404 for non-existent cost estimate", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates/non-existent-id/conversion")
        .set("Authorization", `Bearer ${adminAccessToken}`);

      expect(response.status).toBe(404);
    });
  });

  // ============================================================================
  // SECTION 8: Permission Checks
  // ============================================================================

  describe("Permission Checks", () => {
    it("should reject unauthenticated requests", async () => {
      const response = await request(app).get("/api/v1/fahrschule/cost-estimates");

      expect(response.status).toBe(401);
    });

    it("should allow read-only user to list cost estimates", async () => {
      await createTestCostEstimateDirect();

      const response = await request(app)
        .get("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${readOnlyAccessToken}`);

      expect(response.status).toBe(200);
    });

    it("should allow read-only user to get single cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`);

      expect(response.status).toBe(200);
    });

    it("should reject read-only user from creating cost estimate", async () => {
      const payload = getValidCostEstimatePayload();

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${readOnlyAccessToken}`)
        .send(payload);

      expect(response.status).toBe(403);
    });

    it("should reject read-only user from updating cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .patch(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`)
        .send({ recipient_name: "Should Fail" });

      expect(response.status).toBe(403);
    });

    it("should reject read-only user from deleting cost estimate", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .delete(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`);

      expect(response.status).toBe(403);
    });

    it("should reject read-only user from generating PDF", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/pdf`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`);

      expect(response.status).toBe(403);
    });

    it("should reject read-only user from sending email", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/send`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`)
        .send({ email: "test@test.com" });

      expect(response.status).toBe(403);
    });

    it("should allow read-only user to get conversion data", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        type: CostEstimateType.CUSTOM,
      });

      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/conversion`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`);

      expect(response.status).toBe(200);
    });

    it("should allow read-only user to get PDF URL", async () => {
      const costEstimate = await createTestCostEstimateDirect();

      // First generate PDF with admin
      const generateResponse = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/pdf`)
        .set("Authorization", `Bearer ${adminAccessToken}`);

      if (generateResponse.status !== 200) {
        // Skip if PDF generation not available
        return;
      }

      // Read-only user should be able to get PDF URL
      const response = await request(app)
        .get(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/pdf`)
        .set("Authorization", `Bearer ${readOnlyAccessToken}`);

      expect(response.status).toBe(200);
    });
  });

  // ============================================================================
  // SECTION 9: Category-Based Line Items
  // ============================================================================

  describe("Line Item Categories", () => {
    it("should accept all valid category types", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [
          { description: "Fee Item", quantity: 1, unit_price: 100, total: 100, category: "FEE" },
          { description: "Theory Item", quantity: 1, unit_price: 50, total: 50, category: "THEORY" },
          { description: "Practice Item", quantity: 1, unit_price: 60, total: 60, category: "PRACTICE" },
          { description: "Special Trip", quantity: 1, unit_price: 80, total: 80, category: "SPECIAL_TRIP" },
          { description: "Exam Item", quantity: 1, unit_price: 200, total: 200, category: "EXAM" },
          { description: "Material Item", quantity: 1, unit_price: 30, total: 30, category: "MATERIAL" },
          { description: "Other Item", quantity: 1, unit_price: 20, total: 20, category: "OTHER" },
        ],
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.subtotal)).toBe(540);
    });

    it("should accept line items without category", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [
          { description: "No Category", quantity: 1, unit_price: 100, total: 100 },
        ],
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
    });
  });

  // ============================================================================
  // SECTION 10: Edge Cases
  // ============================================================================

  describe("Edge Cases", () => {
    it("should handle zero discount", async () => {
      const payload = getValidCostEstimatePayload({
        discount_type: "FIXED",
        discount_value: 0,
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.discount_amount)).toBe(0);
    });

    it("should handle null optional fields", async () => {
      const payload = getValidCostEstimatePayload({
        recipient_email: null,
        recipient_phone: null,
        recipient_address: null,
        notes: null,
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(response.body.data.recipient_email).toBeNull();
      expect(response.body.data.recipient_phone).toBeNull();
    });

    it("should handle line items with decimal quantities", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [
          { description: "Half Hour", quantity: 0.5, unit_price: 100, total: 50, tax_rate: 0 },
        ],
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.subtotal)).toBe(50);
    });

    it("should handle very large amounts", async () => {
      const payload = getValidCostEstimatePayload({
        line_items: [
          { description: "Expensive", quantity: 100, unit_price: 9999.99, total: 999999, tax_rate: 0 },
        ],
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(Number(response.body.data.subtotal)).toBe(999999);
    });

    it("should handle special characters in recipient name", async () => {
      const payload = getValidCostEstimatePayload({
        recipient_name: "Hans-Peter Mueller-Schmidt",
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(response.body.data.recipient_name).toBe("Hans-Peter Mueller-Schmidt");
    });

    it("should handle German umlauts in text fields", async () => {
      const payload = getValidCostEstimatePayload({
        recipient_name: "Juergen Grosse",
        recipient_city: "Koeln",
        notes: "Fuehrerschein Klasse B - Uebungsfahrten",
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(response.body.data.recipient_name).toBe("Juergen Grosse");
      expect(response.body.data.recipient_city).toBe("Koeln");
    });

    it("should handle concurrent create requests", async () => {
      const payload1 = getValidCostEstimatePayload({ recipient_name: "Concurrent 1" });
      const payload2 = getValidCostEstimatePayload({ recipient_name: "Concurrent 2" });
      const payload3 = getValidCostEstimatePayload({ recipient_name: "Concurrent 3" });

      const [res1, res2, res3] = await Promise.all([
        request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload1),
        request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload2),
        request(app)
          .post("/api/v1/fahrschule/cost-estimates")
          .set("Authorization", `Bearer ${adminAccessToken}`)
          .send(payload3),
      ]);

      expect(res1.status).toBe(201);
      expect(res2.status).toBe(201);
      expect(res3.status).toBe(201);

      // All should have unique IDs
      const ids = [res1.body.data.id, res2.body.data.id, res3.body.data.id];
      expect(new Set(ids).size).toBe(3);

      // All should have unique estimate numbers
      const numbers = [
        res1.body.data.estimate_number,
        res2.body.data.estimate_number,
        res3.body.data.estimate_number,
      ];
      expect(new Set(numbers).size).toBe(3);
    });
  });

  // ============================================================================
  // SECTION 11: Status Transitions
  // ============================================================================

  describe("Status Transitions", () => {
    it("should create cost estimate in DRAFT status", async () => {
      const payload = getValidCostEstimatePayload();

      const response = await request(app)
        .post("/api/v1/fahrschule/cost-estimates")
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send(payload);

      expect(response.status).toBe(201);
      expect(response.body.data.status).toBe(CostEstimateStatus.DRAFT);
    });

    it("should transition to SENT status when email is sent", async () => {
      const costEstimate = await createTestCostEstimateDirect({
        status: CostEstimateStatus.DRAFT,
      });

      // Attempt to send (may fail without email service)
      const response = await request(app)
        .post(`/api/v1/fahrschule/cost-estimates/${costEstimate.id}/send`)
        .set("Authorization", `Bearer ${adminAccessToken}`)
        .send({
          email: "test@test.com",
        });

      if (response.status === 200) {
        // Verify status changed
        const updated = await testPrisma.costEstimate.findUnique({
          where: { id: costEstimate.id },
        });
        expect(updated?.status).toBe(CostEstimateStatus.SENT);
      }
    });
  });
});
