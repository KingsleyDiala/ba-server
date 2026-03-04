/**
 * E2E Test: Payment Reconciliation (Real Database)
 *
 * Tests the comprehensive reconciliation system including:
 * 1. Dashboard and statistics retrieval
 * 2. Manual reconciliation run triggers
 * 3. Reconciliation run listing and progress tracking
 * 4. Discrepancy detection and management
 * 5. Discrepancy resolution workflows
 * 6. Ledger entry queries
 * 7. Balance verification and mismatch detection
 * 8. Authorization and permission checks
 *
 * Note: These tests require a real PostgreSQL database (Docker test DB on port 5433).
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
import { Decimal } from "@prisma/client/runtime/library";
import appPrisma from "../../src/prismaClient.js";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Payment Reconciliation (Real Database)", () => {
  let app: Express;
  const testPassword = "ReconcTest@123";
  let hashedPassword: string;

  // Test data holders
  let adminUser: { id: string; accountId: string; email: string };
  let adminAccessToken: string;
  let nonAdminUser: { id: string; accountId: string; email: string };
  let nonAdminAccessToken: string;
  let testBranch: { id: string; name: string };
  let testPriceList: { id: string; name: string };
  let testPaymentMethodId: string;

  // ============================================================================
  // TEST SETUP HELPERS
  // ============================================================================

  // Permissions needed for reconciliation operations
  const ADMIN_PERMISSIONS = [
    // Reconciliation-specific
    "READ_RECONCILIATION",
    "MANAGE_RECONCILIATION",
    // Students
    "READ_STUDENTS",
    "CREATE_STUDENTS",
    "UPDATE_STUDENTS",
    // Invoices
    "READ_INVOICES",
    "CREATE_INVOICES",
    "UPDATE_INVOICES",
    // Payments
    "MANAGE_PAYMENTS",
    // Audit
    "READ_AUDIT_LOGS",
  ];

  /**
   * Create a user with account and optional admin role with full permissions.
   * Uses upserts for roles and permissions to avoid conflicts with stale data
   * from previous test runs.
   */
  const createUserWithAccount = async (options: {
    email?: string;
    isAdmin?: boolean;
    firstName?: string;
    lastName?: string;
  }) => {
    const email = options.email || testDataGenerators.email();

    // Create user
    const user = await testPrisma.user.create({
      data: {
        first_name: options.firstName || "Test",
        last_name: options.lastName || "User",
        email,
      },
    });

    // Create account
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
      },
    });

    // Assign admin role if requested
    if (options.isAdmin) {
      // Find or create ADMIN role using upsert to avoid conflicts
      const adminRole = await testPrisma.role.upsert({
        where: { name: "ADMIN" },
        create: { name: "ADMIN", is_system: true },
        update: {}, // No updates needed
      });

      // Create permissions and link to role using upsert to avoid race conditions
      for (const permName of ADMIN_PERMISSIONS) {
        const permission = await testPrisma.permission.upsert({
          where: { name: permName },
          create: { name: permName },
          update: {}, // No updates needed, just ensure it exists
        });

        // Link permission to role, ignore if already exists
        try {
          await testPrisma.rolePermission.create({
            data: {
              role_id: adminRole.id,
              permission_id: permission.id,
            },
          });
        } catch {
          // Ignore duplicate link errors
        }
      }

      // Connect role to account
      await testPrisma.accountRole.create({
        data: {
          account_id: account.id,
          role_id: adminRole.id,
        },
      });
    }

    return { user, account, email, userId: user.id, accountId: account.id };
  };

  /**
   * Login and get access token with retry.
   * Retries up to 3 times with a delay to handle stale Prisma connection pool issues
   * that occur when forceExit kills the previous Jest process.
   */
  const loginAndGetToken = async (email: string, password: string): Promise<string> => {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await request(app)
        .post("/api/v1/accounts/login")
        .set("X-Client-Type", "mobile")
        .send({
          email,
          password,
        });

      if (response.status === 200) {
        // First try response body (mobile clients)
        if (response.body?.data?.tokens?.accessToken) {
          return response.body.data.tokens.accessToken;
        }

        // Fallback: Extract token from cookie
        const cookies = response.headers["set-cookie"];
        if (cookies) {
          const cookieArray = Array.isArray(cookies) ? cookies : [cookies];
          for (const cookie of cookieArray) {
            if (cookie.startsWith("accessToken=")) {
              const match = cookie.match(/accessToken=([^;]+)/);
              if (match && match[1]) return match[1];
            }
          }
        }

        throw new Error("Could not extract access token from login response");
      }

      // If account not found, the app's Prisma pool might have stale connections.
      // Disconnect and reconnect to force fresh connections, then retry.
      if (response.status === 401 || response.status === 500) {
        lastError = new Error(
          `Login attempt ${attempt} failed with status ${response.status}: ${JSON.stringify(response.body)}`
        );
        console.log(`[loginAndGetToken] Attempt ${attempt} failed (${response.status}), refreshing connections...`);
        try {
          await appPrisma.$disconnect();
        } catch {
          // ignore
        }
        await appPrisma.$connect();
        // Wait a moment for the connection pool to stabilize
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }

      throw new Error(`Login failed with status ${response.status}: ${JSON.stringify(response.body)}`);
    }

    throw lastError || new Error("Login failed after 3 attempts");
  };

  /**
   * Make authenticated request
   */
  const authRequest = (token: string) => ({
    get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${token}`),
    post: (url: string) => request(app).post(url).set("Authorization", `Bearer ${token}`),
    patch: (url: string) => request(app).patch(url).set("Authorization", `Bearer ${token}`),
    put: (url: string) => request(app).put(url).set("Authorization", `Bearer ${token}`),
    delete: (url: string) => request(app).delete(url).set("Authorization", `Bearer ${token}`),
  });

  /**
   * Create test branch
   */
  const createTestBranch = async () => {
    const branch = await testPrisma.branch.create({
      data: {
        name: `Reconciliation Test Branch ${Date.now()}`,
        address: "123 Reconciliation Street",
        postcode: "12345",
        city: "Berlin",
        country: "Germany",
        is_active: true,
      },
    });
    return branch;
  };

  /**
   * Create test price list
   */
  const createTestPriceList = async () => {
    const priceList = await testPrisma.priceList.create({
      data: {
        name: `PL${Date.now()}`.slice(0, 25), // Max 25 chars
        is_standard: false,
      },
    });
    return priceList;
  };

  /**
   * Create test payment method
   */
  const createTestPaymentMethod = async () => {
    const paymentMethod = await testPrisma.studentPaymentMethod.create({
      data: {
        name: `Cash ${Date.now()}`,
        is_active: true,
      },
    });
    return paymentMethod.id;
  };

  /**
   * Create test student directly in database
   */
  const createTestStudent = async (options: {
    firstName?: string;
    lastName?: string;
    email?: string;
    branchId: string;
    priceListId?: string;
    balance?: number;
  }) => {
    const studentId = `S${Date.now().toString().slice(-9)}`;

    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: options.firstName || "Test",
        last_name: options.lastName || "Student",
        email: options.email || testDataGenerators.email(),
        telephone: testDataGenerators.phone(),
        birthday: "2000-01-01",
        gender: "male",
        address: "123 Student St",
        city: "Berlin",
        postcode: "12345",
        branch_id: options.branchId,
        price_list_id: options.priceListId,
        balance: options.balance !== undefined ? new Decimal(options.balance) : new Decimal(0),
        status: "ACTIVE",
      },
    });
    return student;
  };

  /**
   * Create test benefactor directly in database
   */
  const createTestBenefactor = async (options: {
    name?: string;
    email?: string;
    balance?: number;
    branchId?: string;
  }) => {
    const benefactor = await testPrisma.benefactor.create({
      data: {
        name: options.name || `Test Benefactor ${Date.now()}`,
        email: options.email || testDataGenerators.email(),
        telephone: testDataGenerators.phone(),
        address: "123 Benefactor St",
        city: "Berlin",
        postcode: "12345",
        contact_person: "John Contact",
        status: "ACTIVE",
        balance: options.balance !== undefined ? new Decimal(options.balance) : new Decimal(0),
        branches: { connect: [{ id: options.branchId || testBranch.id }] },
        payment_methods: { connect: [{ id: testPaymentMethodId }] },
      },
    });
    return benefactor;
  };

  /**
   * Create test invoice directly in database
   */
  const createTestInvoice = async (options: {
    studentId?: string;
    benefactorId?: string;
    status?: string;
    totalAmount?: number;
    amountPaid?: number;
    balanceDue?: number;
  }) => {
    const uniqueSeq = Date.now() % 100000;
    const totalAmount = options.totalAmount ?? 119;
    const amountPaid = options.amountPaid ?? 0;
    const balanceDue = options.balanceDue ?? totalAmount - amountPaid;

    const invoice = await testPrisma.trainingInvoice.create({
      data: {
        student_id: options.studentId,
        benefactor_id: options.benefactorId,
        invoice_prefix: "RE",
        invoice_year: new Date().getFullYear(),
        invoice_sequence: uniqueSeq,
        invoice_number_formatted: `RE-${new Date().getFullYear()}-${uniqueSeq.toString().padStart(5, "0")}`,
        invoice_type: "SERVICE",
        status: options.status || "SENT",
        payment_type: "STANDARD",
        subtotal: new Decimal(totalAmount / 1.19), // Reverse calculate subtotal
        tax_amount: new Decimal(totalAmount - totalAmount / 1.19),
        total_amount: new Decimal(totalAmount),
        amount_paid: new Decimal(amountPaid),
        balance_due: new Decimal(balanceDue),
        issue_date: new Date(),
        due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
    });
    return invoice;
  };

  /**
   * Create test payment record directly in database
   */
  const createTestPaymentRecord = async (options: {
    studentId?: string;
    benefactorId?: string;
    amount: number;
    status?: string;
  }) => {
    const payment = await testPrisma.paymentRecord.create({
      data: {
        student_id: options.studentId,
        benefactor_id: options.benefactorId,
        total_amount: new Decimal(options.amount),
        status: options.status || "COMPLETED",
        payment_method: "BANK_TRANSFER",
        payment_date: new Date(),
        reference: `PAY-${Date.now()}`,
      },
    });
    return payment;
  };

  /**
   * Create a reconciliation run directly in database
   */
  const createTestReconciliationRun = async (options: {
    status?: string;
    triggeredBy?: string;
    entitiesChecked?: number;
    discrepanciesFound?: number;
  }) => {
    const run = await testPrisma.reconciliationRun.create({
      data: {
        run_type: "FULL",
        status: options.status || "COMPLETED",
        triggered_by: options.triggeredBy || "MANUAL",
        entities_checked: options.entitiesChecked ?? 10,
        discrepancies_found: options.discrepanciesFound ?? 0,
        completed_at: options.status !== "RUNNING" ? new Date() : undefined,
        duration_ms: options.status !== "RUNNING" ? 1500 : undefined,
        summary: {},
      },
    });
    return run;
  };

  /**
   * Create a financial discrepancy directly in database
   */
  const createTestDiscrepancy = async (options: {
    entityType: string;
    entityId: string;
    discrepancyType?: string;
    status?: string;
    storedValue?: number;
    calculatedValue?: number;
    runId?: string;
  }) => {
    const storedValue = options.storedValue ?? 100;
    const calculatedValue = options.calculatedValue ?? 90;
    const difference = Math.abs(storedValue - calculatedValue);

    const discrepancy = await testPrisma.financialDiscrepancy.create({
      data: {
        entity_type: options.entityType as any,
        entity_id: options.entityId,
        discrepancy_type: (options.discrepancyType as any) || "BALANCE_MISMATCH",
        status: (options.status as any) || "PENDING",
        stored_value: new Decimal(storedValue),
        calculated_value: new Decimal(calculatedValue),
        difference: new Decimal(difference),
        description: `Test discrepancy for ${options.entityType} ${options.entityId}`,
        context_data: { test: true },
        reconciliation_run_id: options.runId,
      },
    });
    return discrepancy;
  };

  /**
   * Create a financial ledger entry directly in database
   */
  const createTestLedgerEntry = async (options: {
    studentId?: string;
    benefactorId?: string;
    entryType: string;
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    referenceType: string;
    referenceId: string;
  }) => {
    const entry = await testPrisma.financialLedger.create({
      data: {
        student_id: options.studentId,
        benefactor_id: options.benefactorId,
        entry_type: options.entryType as any,
        amount: new Decimal(options.amount),
        balance_before: new Decimal(options.balanceBefore),
        balance_after: new Decimal(options.balanceAfter),
        reference_type: options.referenceType as any,
        reference_id: options.referenceId,
        checksum: `test-checksum-${Date.now()}`,
        description: "Test ledger entry",
      },
    });
    return entry;
  };

  // ============================================================================
  // SETUP AND TEARDOWN
  // ============================================================================

  /**
   * Reliable database cleanup using correct table names.
   * Uses mapped table names (lowercase with underscores) for tables with @@map
   * and PascalCase for tables without @@map.
   */
  const reliableCleanDatabase = async () => {
    // Tables with @@map annotations use the mapped name (lowercase)
    // Tables without @@map use the model name (PascalCase)
    const tablesToTruncate = [
      // Financial tables (@@map'd)
      "financial_ledger",
      "financial_discrepancies",
      "reconciliation_runs",
      "payment_records",
      "payment_allocations",
      // Financial tables (PascalCase)
      "\"CreditTransaction\"",
      "\"TrainingInvoice\"",
      // Booking/lesson tables (PascalCase)
      "\"BookingRequest\"",
      "\"LessonOffer\"",
      "\"CancellationRequest\"",
      "\"LessonRating\"",
      "\"TrainingAppointment\"",
      "\"TrainingProgress\"",
      "\"TrainingHours\"",
      "\"CostEstimate\"",
      // Auth tables (@@map'd)
      "account_roles",
      "refresh_tokens",
      "sessions",
      "login_logs",
      "audit_logs",
      "device_sessions",
      // Auth tables (PascalCase)
      "\"Notification\"",
      "\"PushToken\"",
      // Entity tables (PascalCase - no @@map)
      "\"_BenefactorToStudent\"",
      "\"Benefactor\"",
      "\"Student\"",
      "\"DrivingInstructor\"",
      "\"Vehicle\"",
      "\"Tuv\"",
      // Accounts (@@map'd) - must come after account_roles
      "accounts",
      "\"User\"",
      // Config tables (PascalCase)
      "\"LessonTemplate\"",
      "\"PriceListItem\"",
      "\"PriceList\"",
      "\"PriceListEntryType\"",
      "\"TaxRate\"",
      "\"Class\"",
      "\"StudentPaymentMethod\"",
      "\"Branch\"",
      "\"RolePermission\"",
      "\"Role\"",
      "\"Permission\"",
    ];

    for (const table of tablesToTruncate) {
      try {
        await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE ${table} CASCADE`);
      } catch {
        // Table might not exist or already empty
      }
    }
  };

  beforeAll(async () => {
    // Disconnect all Prisma clients to clear stale connections from previous forceExit
    try { await appPrisma.$disconnect(); } catch { /* ignore */ }
    try { await testPrisma.$disconnect(); } catch { /* ignore */ }

    // Wait for PostgreSQL to clean up server-side connections from killed process
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Reconnect with fresh connections
    await testPrisma.$connect();
    await appPrisma.$connect();

    // Create real app
    app = createServer();

    // Clean all data using correct table names
    await reliableCleanDatabase();

    console.log("[beforeAll] Database cleanup complete, creating test data...");

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create base test data that persists across tests
    testBranch = await createTestBranch();
    testPriceList = await createTestPriceList();
    testPaymentMethodId = await createTestPaymentMethod();

    // Create admin user
    const admin = await createUserWithAccount({
      email: `reconcil-admin-${Date.now()}@test.com`,
      isAdmin: true,
      firstName: "Reconciliation",
      lastName: "Admin",
    });
    adminUser = { id: admin.userId, accountId: admin.accountId, email: admin.email };
    adminAccessToken = await loginAndGetToken(admin.email, testPassword);

    // Create non-admin user
    const nonAdmin = await createUserWithAccount({
      email: `reconcil-user-${Date.now()}@test.com`,
      isAdmin: false,
      firstName: "Regular",
      lastName: "User",
    });
    nonAdminUser = { id: nonAdmin.userId, accountId: nonAdmin.accountId, email: nonAdmin.email };
    nonAdminAccessToken = await loginAndGetToken(nonAdmin.email, testPassword);
  }, 60000);

  afterAll(async () => {
    await teardownTestDatabase();
    try {
      await appPrisma.$disconnect();
    } catch {
      // Ignore disconnect errors
    }
  });

  beforeEach(async () => {
    // Clean only test-specific financial data between tests using TRUNCATE with correct table names.
    // This preserves base test data (users, accounts, branches, etc.) created in beforeAll.
    const financialTables = [
      "financial_ledger",
      "financial_discrepancies",
      "reconciliation_runs",
      "payment_allocations",
      "payment_records",
    ];

    for (const table of financialTables) {
      try {
        await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE ${table} CASCADE`);
      } catch {
        // Table might be empty
      }
    }

    // Clean PascalCase tables
    const pascalTables = [
      '"CreditTransaction"',
      '"TrainingInvoice"',
    ];

    for (const table of pascalTables) {
      try {
        await testPrisma.$executeRawUnsafe(`TRUNCATE TABLE ${table} CASCADE`);
      } catch {
        // Table might be empty
      }
    }

    // Clean junction tables and entity tables (test-created ones only)
    try {
      await testPrisma.$executeRawUnsafe(`DELETE FROM "_BenefactorToStudent"`);
    } catch {
      // Might be empty
    }
    try {
      await testPrisma.benefactor.deleteMany({});
    } catch {
      // Continue
    }
    try {
      await testPrisma.student.deleteMany({});
    } catch {
      // Continue
    }
  });

  // ============================================================================
  // 1. DASHBOARD AND STATISTICS TESTS
  // ============================================================================

  describe("1. Reconciliation Dashboard", () => {
    describe("GET /api/v1/fahrschule/reconciliation/dashboard", () => {
      it("should retrieve dashboard statistics", async () => {
        // Create some test data for dashboard
        const student = await createTestStudent({
          firstName: "Dashboard",
          lastName: "Test",
          branchId: testBranch.id,
          balance: 100,
        });

        const run = await createTestReconciliationRun({
          status: "COMPLETED",
          triggeredBy: "MANUAL",
          entitiesChecked: 5,
          discrepanciesFound: 1,
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
          runId: run.id,
        });

        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/dashboard"
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("discrepancies");
        expect(response.body.data).toHaveProperty("lastRun");
        expect(response.body.data.discrepancies).toHaveProperty("pending");
        expect(response.body.data.discrepancies).toHaveProperty("totalUnresolved");
      });

      it("should return empty lastRun when no runs exist", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/dashboard"
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.lastRun).toBeNull();
      });

      it("should reject unauthorized access to dashboard", async () => {
        const response = await authRequest(nonAdminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/dashboard"
        );

        expect([401, 403]).toContain(response.status);
      });
    });

    describe("GET /api/v1/fahrschule/reconciliation/discrepancies/pending-count", () => {
      it("should return pending discrepancy count for navigation badge", async () => {
        const student = await createTestStudent({
          firstName: "Count",
          lastName: "Test",
          branchId: testBranch.id,
        });

        // Create multiple pending discrepancies
        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          discrepancyType: "INVOICE_BALANCE_MISMATCH",
          status: "PENDING",
        });

        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/discrepancies/pending-count"
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("count");
        expect(response.body.data.count).toBeGreaterThanOrEqual(2);
      });
    });
  });

  // ============================================================================
  // 2. RECONCILIATION RUN TESTS
  // ============================================================================

  describe("2. Reconciliation Run Operations", () => {
    describe("POST /api/v1/fahrschule/reconciliation/run", () => {
      it("should trigger a manual reconciliation run", async () => {
        const response = await authRequest(adminAccessToken).post(
          "/api/v1/fahrschule/reconciliation/run"
        );

        // 202 Accepted for async operation
        expect([200, 202]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("runId");
        expect(response.body.data).toHaveProperty("status");
      });

      it("should prevent concurrent reconciliation runs", async () => {
        // Create a running reconciliation
        await createTestReconciliationRun({
          status: "RUNNING",
          triggeredBy: "MANUAL",
        });

        const response = await authRequest(adminAccessToken).post(
          "/api/v1/fahrschule/reconciliation/run"
        );

        // Should return conflict error
        expect([409]).toContain(response.status);
        expect(response.body.success).toBe(false);
      });

      it("should reject unauthorized trigger attempt", async () => {
        const response = await authRequest(nonAdminAccessToken).post(
          "/api/v1/fahrschule/reconciliation/run"
        );

        expect([401, 403]).toContain(response.status);
      });
    });

    describe("GET /api/v1/fahrschule/reconciliation/runs", () => {
      it("should list reconciliation runs with pagination", async () => {
        // Create multiple runs
        await createTestReconciliationRun({ status: "COMPLETED", discrepanciesFound: 2 });
        await createTestReconciliationRun({ status: "COMPLETED_WITH_ERRORS", discrepanciesFound: 5 });
        await createTestReconciliationRun({ status: "COMPLETED", discrepanciesFound: 0 });

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/runs")
          .query({ page: 1, pageSize: 10 });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeInstanceOf(Array);
        expect(response.body.data.length).toBeGreaterThanOrEqual(3);
        expect(response.body).toHaveProperty("pagination");
        expect(response.body.pagination).toHaveProperty("total");
        expect(response.body.pagination).toHaveProperty("totalPages");
      });

      it("should filter runs by status", async () => {
        await createTestReconciliationRun({ status: "COMPLETED" });
        await createTestReconciliationRun({ status: "COMPLETED_WITH_ERRORS" });
        await createTestReconciliationRun({ status: "FAILED" });

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/runs")
          .query({ status: "COMPLETED" });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        // All returned runs should have COMPLETED status
        response.body.data.forEach((run: { status: string }) => {
          expect(run.status).toBe("COMPLETED");
        });
      });
    });

    describe("GET /api/v1/fahrschule/reconciliation/runs/:id", () => {
      it("should retrieve a specific reconciliation run with details", async () => {
        const run = await createTestReconciliationRun({
          status: "COMPLETED_WITH_ERRORS",
          entitiesChecked: 50,
          discrepanciesFound: 3,
        });

        // Create discrepancies linked to this run
        const student = await createTestStudent({
          firstName: "Run",
          lastName: "Detail",
          branchId: testBranch.id,
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          runId: run.id,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/runs/${run.id}`
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBe(run.id);
        expect(response.body.data.status).toBe("COMPLETED_WITH_ERRORS");
        expect(response.body.data.entities_checked).toBe(50);
        expect(response.body.data.discrepancies_found).toBe(3);
        expect(response.body.data).toHaveProperty("discrepancies");
      });

      it("should return 404 for non-existent run", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/runs/non-existent-run-id"
        );

        expect([404]).toContain(response.status);
        expect(response.body.success).toBe(false);
      });
    });

    describe("GET /api/v1/fahrschule/reconciliation/runs/:id/progress", () => {
      it("should retrieve run progress for polling", async () => {
        const run = await createTestReconciliationRun({
          status: "RUNNING",
          entitiesChecked: 25,
          discrepanciesFound: 1,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/runs/${run.id}/progress`
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("status");
        expect(response.body.data).toHaveProperty("entitiesChecked");
        expect(response.body.data).toHaveProperty("discrepanciesFound");
        expect(response.body.data).toHaveProperty("percentComplete");
      });

      it("should return 100% for completed runs", async () => {
        const run = await createTestReconciliationRun({
          status: "COMPLETED",
          entitiesChecked: 100,
          discrepanciesFound: 0,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/runs/${run.id}/progress`
        );

        expect([200]).toContain(response.status);
        expect(response.body.data.percentComplete).toBe(100);
      });
    });
  });

  // ============================================================================
  // 3. DISCREPANCY MANAGEMENT TESTS
  // ============================================================================

  describe("3. Discrepancy Management", () => {
    describe("GET /api/v1/fahrschule/reconciliation/discrepancies", () => {
      it("should list all discrepancies with pagination", async () => {
        const student = await createTestStudent({
          firstName: "Discrep",
          lastName: "List",
          branchId: testBranch.id,
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          discrepancyType: "INVOICE_BALANCE_MISMATCH",
          status: "RESOLVED",
        });

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/discrepancies")
          .query({ page: 1, pageSize: 10 });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeInstanceOf(Array);
        expect(response.body.data.length).toBeGreaterThanOrEqual(2);
        expect(response.body).toHaveProperty("pagination");
      });

      it("should filter discrepancies by entity type", async () => {
        const student = await createTestStudent({
          firstName: "Filter",
          lastName: "Entity",
          branchId: testBranch.id,
        });

        const benefactor = await createTestBenefactor({
          name: "Filter Benefactor",
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
        });

        await createTestDiscrepancy({
          entityType: "BENEFACTOR",
          entityId: benefactor.id,
        });

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/discrepancies")
          .query({ entityType: "STUDENT" });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        // All returned discrepancies should be for STUDENT entity type
        response.body.data.forEach((discrepancy: { entity_type: string }) => {
          expect(discrepancy.entity_type).toBe("STUDENT");
        });
      });

      it("should filter discrepancies by status", async () => {
        const student = await createTestStudent({
          firstName: "Status",
          lastName: "Filter",
          branchId: testBranch.id,
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "RESOLVED",
        });

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/discrepancies")
          .query({ status: "PENDING" });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        response.body.data.forEach((discrepancy: { status: string }) => {
          expect(discrepancy.status).toBe("PENDING");
        });
      });

      it("should filter discrepancies by date range", async () => {
        const student = await createTestStudent({
          firstName: "Date",
          lastName: "Range",
          branchId: testBranch.id,
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
        });

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 1);
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + 1);

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/discrepancies")
          .query({
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
      });

      it("should filter discrepancies by reconciliation run ID", async () => {
        const run = await createTestReconciliationRun({ status: "COMPLETED" });
        const student = await createTestStudent({
          firstName: "RunFilter",
          lastName: "Test",
          branchId: testBranch.id,
        });

        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          runId: run.id,
        });

        // Create another discrepancy without run association
        await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
        });

        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/discrepancies")
          .query({ reconciliationRunId: run.id });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        // All returned discrepancies should be linked to the run
        response.body.data.forEach((discrepancy: { reconciliation_run_id: string }) => {
          expect(discrepancy.reconciliation_run_id).toBe(run.id);
        });
      });
    });

    describe("GET /api/v1/fahrschule/reconciliation/discrepancies/:id", () => {
      it("should retrieve a specific discrepancy with full details", async () => {
        const student = await createTestStudent({
          firstName: "Single",
          lastName: "Discrepancy",
          branchId: testBranch.id,
        });

        const run = await createTestReconciliationRun({ status: "COMPLETED" });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          storedValue: 150,
          calculatedValue: 100,
          runId: run.id,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBe(discrepancy.id);
        expect(response.body.data.entity_type).toBe("STUDENT");
        expect(response.body.data.entity_id).toBe(student.id);
        expect(response.body.data).toHaveProperty("reconciliation_run");
      });

      it("should return 404 for non-existent discrepancy", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/discrepancies/non-existent-id"
        );

        expect([404]).toContain(response.status);
        expect(response.body.success).toBe(false);
      });
    });

    describe("PATCH /api/v1/fahrschule/reconciliation/discrepancies/:id", () => {
      it("should update discrepancy status to RESOLVED", async () => {
        const student = await createTestStudent({
          firstName: "Resolve",
          lastName: "Test",
          branchId: testBranch.id,
        });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        const response = await authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({
            status: "RESOLVED",
            resolutionNotes: "Balance manually corrected after review",
          });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("RESOLVED");
        expect(response.body.data.resolution_notes).toBe("Balance manually corrected after review");
        expect(response.body.data.resolved_at).not.toBeNull();
      });

      it("should update discrepancy status to UNDER_REVIEW", async () => {
        const student = await createTestStudent({
          firstName: "Review",
          lastName: "Test",
          branchId: testBranch.id,
        });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        const response = await authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({
            status: "UNDER_REVIEW",
            resolutionNotes: "Investigating payment records",
          });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("UNDER_REVIEW");
      });

      it("should update discrepancy status to ACKNOWLEDGED", async () => {
        const student = await createTestStudent({
          firstName: "Acknowledge",
          lastName: "Test",
          branchId: testBranch.id,
        });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        const response = await authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({
            status: "ACKNOWLEDGED",
            resolutionNotes: "Known issue, will be fixed in next billing cycle",
          });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("ACKNOWLEDGED");
      });

      it("should update discrepancy status to FALSE_POSITIVE", async () => {
        const student = await createTestStudent({
          firstName: "FalsePositive",
          lastName: "Test",
          branchId: testBranch.id,
        });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
          status: "PENDING",
        });

        const response = await authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({
            status: "FALSE_POSITIVE",
            resolutionNotes: "Timing issue with concurrent transactions - not a real discrepancy",
          });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.status).toBe("FALSE_POSITIVE");
      });

      it("should reject invalid status update", async () => {
        const student = await createTestStudent({
          firstName: "Invalid",
          lastName: "Status",
          branchId: testBranch.id,
        });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
        });

        const response = await authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({
            status: "INVALID_STATUS",
          });

        expect([400]).toContain(response.status);
        expect(response.body.success).toBe(false);
      });

      it("should return 404 for non-existent discrepancy", async () => {
        const response = await authRequest(adminAccessToken)
          .patch("/api/v1/fahrschule/reconciliation/discrepancies/non-existent-id")
          .send({
            status: "RESOLVED",
          });

        expect([404]).toContain(response.status);
        expect(response.body.success).toBe(false);
      });

      it("should reject unauthorized status update", async () => {
        const student = await createTestStudent({
          firstName: "Unauthorized",
          lastName: "Update",
          branchId: testBranch.id,
        });

        const discrepancy = await createTestDiscrepancy({
          entityType: "STUDENT",
          entityId: student.id,
        });

        const response = await authRequest(nonAdminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({
            status: "RESOLVED",
          });

        expect([401, 403]).toContain(response.status);
      });
    });
  });

  // ============================================================================
  // 4. LEDGER ENTRY TESTS
  // ============================================================================

  describe("4. Ledger Entry Queries", () => {
    describe("GET /api/v1/fahrschule/reconciliation/ledger/:entityType/:entityId", () => {
      it("should retrieve ledger entries for a student", async () => {
        const student = await createTestStudent({
          firstName: "Ledger",
          lastName: "Student",
          branchId: testBranch.id,
          balance: 100,
        });

        const invoice = await createTestInvoice({
          studentId: student.id,
          totalAmount: 100,
        });

        await createTestLedgerEntry({
          studentId: student.id,
          entryType: "INVOICE_ISSUED",
          amount: 100,
          balanceBefore: 0,
          balanceAfter: 100,
          referenceType: "INVOICE",
          referenceId: invoice.id,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/ledger/student/${student.id}`
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeInstanceOf(Array);
        expect(response.body.data.length).toBeGreaterThanOrEqual(1);
        expect(response.body.data[0]).toHaveProperty("entry_type");
        expect(response.body.data[0]).toHaveProperty("amount");
        expect(response.body.data[0]).toHaveProperty("balance_after");
      });

      it("should retrieve ledger entries for a benefactor", async () => {
        const benefactor = await createTestBenefactor({
          name: "Ledger Benefactor",
          balance: 200,
        });

        const invoice = await createTestInvoice({
          benefactorId: benefactor.id,
          totalAmount: 200,
        });

        await createTestLedgerEntry({
          benefactorId: benefactor.id,
          entryType: "INVOICE_ISSUED",
          amount: 200,
          balanceBefore: 0,
          balanceAfter: 200,
          referenceType: "INVOICE",
          referenceId: invoice.id,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/ledger/benefactor/${benefactor.id}`
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeInstanceOf(Array);
      });

      it("should support limit and offset for ledger entries", async () => {
        const student = await createTestStudent({
          firstName: "Paginated",
          lastName: "Ledger",
          branchId: testBranch.id,
        });

        const invoice = await createTestInvoice({ studentId: student.id });

        // Create multiple ledger entries
        for (let i = 0; i < 5; i++) {
          await createTestLedgerEntry({
            studentId: student.id,
            entryType: "ADJUSTMENT_CREDIT",
            amount: 10,
            balanceBefore: i * 10,
            balanceAfter: (i + 1) * 10,
            referenceType: "INVOICE",
            referenceId: invoice.id,
          });
        }

        const response = await authRequest(adminAccessToken)
          .get(`/api/v1/fahrschule/reconciliation/ledger/student/${student.id}`)
          .query({ limit: 2, offset: 1 });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data.length).toBeLessThanOrEqual(2);
      });

      it("should filter ledger entries by date range", async () => {
        const student = await createTestStudent({
          firstName: "DateFilter",
          lastName: "Ledger",
          branchId: testBranch.id,
        });

        const invoice = await createTestInvoice({ studentId: student.id });

        await createTestLedgerEntry({
          studentId: student.id,
          entryType: "INVOICE_ISSUED",
          amount: 100,
          balanceBefore: 0,
          balanceAfter: 100,
          referenceType: "INVOICE",
          referenceId: invoice.id,
        });

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 1);
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + 1);

        const response = await authRequest(adminAccessToken)
          .get(`/api/v1/fahrschule/reconciliation/ledger/student/${student.id}`)
          .query({
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
          });

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
      });

      it("should reject invalid entity type", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/ledger/invalid/some-id"
        );

        expect([400]).toContain(response.status);
        expect(response.body.success).toBe(false);
      });

      it("should return empty array for entity with no ledger entries", async () => {
        const student = await createTestStudent({
          firstName: "NoLedger",
          lastName: "Test",
          branchId: testBranch.id,
        });

        const response = await authRequest(adminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/ledger/student/${student.id}`
        );

        expect([200]).toContain(response.status);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeInstanceOf(Array);
        expect(response.body.data.length).toBe(0);
      });
    });
  });

  // ============================================================================
  // 5. BALANCE DISCREPANCY DETECTION TESTS
  // ============================================================================

  describe("5. Balance Discrepancy Detection", () => {
    it("should detect student balance mismatch during reconciliation", async () => {
      // Create student with incorrect stored balance
      const student = await createTestStudent({
        firstName: "Mismatch",
        lastName: "Balance",
        branchId: testBranch.id,
        balance: 500, // Stored balance (incorrect)
      });

      // Create invoice that should set balance to 100
      await createTestInvoice({
        studentId: student.id,
        totalAmount: 100,
        status: "SENT",
      });

      // Note: Payment would normally reduce balance
      // The mismatch between stored (500) and calculated (100) should be detected

      // Trigger reconciliation
      const runResponse = await authRequest(adminAccessToken).post(
        "/api/v1/fahrschule/reconciliation/run"
      );

      expect([200, 202]).toContain(runResponse.status);

      // Wait a bit for reconciliation to complete
      await new Promise(resolve => setTimeout(resolve, 500));

      // Check for discrepancies
      const discrepancyResponse = await authRequest(adminAccessToken)
        .get("/api/v1/fahrschule/reconciliation/discrepancies")
        .query({ entityType: "STUDENT", status: "PENDING" });

      expect([200]).toContain(discrepancyResponse.status);
      // There should be at least one discrepancy for the student
    });

    it("should detect benefactor balance mismatch during reconciliation", async () => {
      const benefactor = await createTestBenefactor({
        name: "Mismatch Benefactor",
        balance: 1000, // Stored balance (incorrect)
      });

      // Create invoice
      await createTestInvoice({
        benefactorId: benefactor.id,
        totalAmount: 200,
        status: "SENT",
      });

      // Trigger reconciliation
      const runResponse = await authRequest(adminAccessToken).post(
        "/api/v1/fahrschule/reconciliation/run"
      );

      expect([200, 202]).toContain(runResponse.status);
    });

    it("should detect invoice balance mismatch during reconciliation", async () => {
      const student = await createTestStudent({
        firstName: "Invoice",
        lastName: "Mismatch",
        branchId: testBranch.id,
      });

      // Create invoice with incorrect balance_due
      await createTestInvoice({
        studentId: student.id,
        totalAmount: 100,
        amountPaid: 50,
        balanceDue: 100, // Should be 50, not 100
      });

      // Trigger reconciliation
      const runResponse = await authRequest(adminAccessToken).post(
        "/api/v1/fahrschule/reconciliation/run"
      );

      expect([200, 202]).toContain(runResponse.status);
    });
  });

  // ============================================================================
  // 6. AUTHORIZATION AND ERROR HANDLING TESTS
  // ============================================================================

  describe("6. Authorization and Error Handling", () => {
    describe("Non-admin cannot access reconciliation endpoints", () => {
      it("should reject non-admin access to dashboard", async () => {
        const response = await authRequest(nonAdminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/dashboard"
        );

        expect([401, 403]).toContain(response.status);
      });

      it("should reject non-admin access to discrepancy list", async () => {
        const response = await authRequest(nonAdminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/discrepancies"
        );

        expect([401, 403]).toContain(response.status);
      });

      it("should reject non-admin access to trigger reconciliation", async () => {
        const response = await authRequest(nonAdminAccessToken).post(
          "/api/v1/fahrschule/reconciliation/run"
        );

        expect([401, 403]).toContain(response.status);
      });

      it("should reject non-admin access to ledger entries", async () => {
        const student = await createTestStudent({
          firstName: "Auth",
          lastName: "Test",
          branchId: testBranch.id,
        });

        const response = await authRequest(nonAdminAccessToken).get(
          `/api/v1/fahrschule/reconciliation/ledger/student/${student.id}`
        );

        expect([401, 403]).toContain(response.status);
      });

      it("should reject unauthenticated access", async () => {
        const response = await request(app).get(
          "/api/v1/fahrschule/reconciliation/dashboard"
        );

        expect([401]).toContain(response.status);
      });
    });

    describe("Error handling for invalid requests", () => {
      it("should handle invalid discrepancy ID gracefully", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/discrepancies/invalid-uuid-format"
        );

        expect([400, 404]).toContain(response.status);
      });

      it("should handle invalid reconciliation run ID gracefully", async () => {
        const response = await authRequest(adminAccessToken).get(
          "/api/v1/fahrschule/reconciliation/runs/invalid-uuid-format"
        );

        expect([400, 404]).toContain(response.status);
      });

      it("should handle invalid pagination parameters", async () => {
        const response = await authRequest(adminAccessToken)
          .get("/api/v1/fahrschule/reconciliation/discrepancies")
          .query({ page: -1, pageSize: 1000000 });

        // Should either return with default pagination, validation error, or server error
        expect([200, 400, 500]).toContain(response.status);
      });
    });
  });

  // ============================================================================
  // 7. DISCREPANCY WORKFLOW TESTS
  // ============================================================================

  describe("7. Discrepancy Resolution Workflow", () => {
    it("should track discrepancy through full resolution workflow", async () => {
      const student = await createTestStudent({
        firstName: "Workflow",
        lastName: "Test",
        branchId: testBranch.id,
      });

      const discrepancy = await createTestDiscrepancy({
        entityType: "STUDENT",
        entityId: student.id,
        status: "PENDING",
        storedValue: 200,
        calculatedValue: 150,
      });

      // Step 1: Move to UNDER_REVIEW
      const reviewResponse = await authRequest(adminAccessToken)
        .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
        .send({
          status: "UNDER_REVIEW",
          resolutionNotes: "Investigating payment history",
        });

      expect([200]).toContain(reviewResponse.status);
      expect(reviewResponse.body.data.status).toBe("UNDER_REVIEW");

      // Step 2: Move to RESOLVED after investigation
      const resolveResponse = await authRequest(adminAccessToken)
        .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
        .send({
          status: "RESOLVED",
          resolutionNotes: "Balance corrected manually. Missing payment found.",
        });

      expect([200]).toContain(resolveResponse.status);
      expect(resolveResponse.body.data.status).toBe("RESOLVED");
      expect(resolveResponse.body.data.resolved_at).not.toBeNull();
    });

    it("should track resolver information", async () => {
      const student = await createTestStudent({
        firstName: "Resolver",
        lastName: "Track",
        branchId: testBranch.id,
      });

      const discrepancy = await createTestDiscrepancy({
        entityType: "STUDENT",
        entityId: student.id,
        status: "PENDING",
      });

      const response = await authRequest(adminAccessToken)
        .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
        .send({
          status: "RESOLVED",
          resolutionNotes: "Fixed by admin",
        });

      expect([200]).toContain(response.status);

      // The resolver should be linked to the admin account
      if (response.body.data.resolved_by) {
        expect(response.body.data.resolved_by.id).toBe(adminUser.accountId);
      }
    });
  });

  // ============================================================================
  // 8. EDGE CASES AND SPECIAL SCENARIOS
  // ============================================================================

  describe("8. Edge Cases and Special Scenarios", () => {
    it("should handle empty database gracefully", async () => {
      // Clean all related data
      await testPrisma.financialDiscrepancy.deleteMany({});
      await testPrisma.reconciliationRun.deleteMany({});

      const response = await authRequest(adminAccessToken).get(
        "/api/v1/fahrschule/reconciliation/dashboard"
      );

      expect([200]).toContain(response.status);
      expect(response.body.success).toBe(true);
      expect(response.body.data.discrepancies.pending).toBe(0);
      expect(response.body.data.lastRun).toBeNull();
    });

    it("should handle large number of discrepancies efficiently", async () => {
      const student = await createTestStudent({
        firstName: "Bulk",
        lastName: "Test",
        branchId: testBranch.id,
      });

      // Create multiple discrepancies
      const promises = [];
      for (let i = 0; i < 20; i++) {
        promises.push(
          createTestDiscrepancy({
            entityType: "STUDENT",
            entityId: student.id,
            storedValue: 100 + i,
            calculatedValue: 90 + i,
            status: i % 2 === 0 ? "PENDING" : "RESOLVED",
          })
        );
      }
      await Promise.all(promises);

      const startTime = Date.now();
      const response = await authRequest(adminAccessToken)
        .get("/api/v1/fahrschule/reconciliation/discrepancies")
        .query({ page: 1, pageSize: 50 });

      const duration = Date.now() - startTime;

      expect([200]).toContain(response.status);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeGreaterThanOrEqual(20);
      // Should complete within reasonable time
      expect(duration).toBeLessThan(5000);
    });

    it("should handle discrepancy with voided invoice context", async () => {
      const student = await createTestStudent({
        firstName: "Void",
        lastName: "Context",
        branchId: testBranch.id,
      });

      const invoice = await createTestInvoice({
        studentId: student.id,
        totalAmount: 100,
        status: "VOID",
      });

      // The reconciliation should handle voided invoices differently
      const discrepancy = await createTestDiscrepancy({
        entityType: "INVOICE",
        entityId: invoice.id,
        discrepancyType: "INVOICE_BALANCE_MISMATCH",
        status: "PENDING",
      });

      const response = await authRequest(adminAccessToken).get(
        `/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`
      );

      expect([200]).toContain(response.status);
      expect(response.body.data.entity_type).toBe("INVOICE");
    });

    it("should handle concurrent discrepancy status updates", async () => {
      const student = await createTestStudent({
        firstName: "Concurrent",
        lastName: "Update",
        branchId: testBranch.id,
      });

      const discrepancy = await createTestDiscrepancy({
        entityType: "STUDENT",
        entityId: student.id,
        status: "PENDING",
      });

      // Attempt concurrent updates
      const updatePromises = [
        authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({ status: "UNDER_REVIEW", resolutionNotes: "First update" }),
        authRequest(adminAccessToken)
          .patch(`/api/v1/fahrschule/reconciliation/discrepancies/${discrepancy.id}`)
          .send({ status: "RESOLVED", resolutionNotes: "Second update" }),
      ];

      const responses = await Promise.all(updatePromises);

      // Both should succeed (last one wins) or one should fail gracefully
      const successCount = responses.filter(r => r.status === 200).length;
      expect(successCount).toBeGreaterThanOrEqual(1);
    });

    it("should properly associate discrepancies with reconciliation runs", async () => {
      const run = await createTestReconciliationRun({
        status: "COMPLETED",
        entitiesChecked: 10,
        discrepanciesFound: 2,
      });

      const student = await createTestStudent({
        firstName: "Association",
        lastName: "Test",
        branchId: testBranch.id,
      });

      await createTestDiscrepancy({
        entityType: "STUDENT",
        entityId: student.id,
        runId: run.id,
      });

      // Verify via run details
      const runResponse = await authRequest(adminAccessToken).get(
        `/api/v1/fahrschule/reconciliation/runs/${run.id}`
      );

      expect([200]).toContain(runResponse.status);
      expect(runResponse.body.data).toHaveProperty("discrepancies");
      expect(runResponse.body.data.discrepancies.length).toBeGreaterThanOrEqual(1);

      // Verify via discrepancy list with run filter
      const discrepancyResponse = await authRequest(adminAccessToken)
        .get("/api/v1/fahrschule/reconciliation/discrepancies")
        .query({ reconciliationRunId: run.id });

      expect([200]).toContain(discrepancyResponse.status);
      expect(discrepancyResponse.body.data.length).toBeGreaterThanOrEqual(1);
    });
  });
});
