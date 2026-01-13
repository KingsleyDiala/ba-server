import { jest } from "@jest/globals";
import request from "supertest";
import express, { type Express } from "express";
import { Decimal } from "@prisma/client/runtime/library";
import {
  DiscrepancyStatus,
  DiscrepancyEntityType,
  DiscrepancyType,
  ReconciliationRunStatus,
  ReconciliationRunType,
  ReconciliationTrigger,
} from "@prisma/client";

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    req.account = { id: "admin-123", email: "admin@test.com" };
    next();
  }),
  requireRoles: jest.fn((..._roles: string[]) => (req: any, res: any, next: any) => next()),
}));

// Mock the services
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js",
  () => ({
    listDiscrepancies: jest.fn(),
    getDiscrepancy: jest.fn(),
    updateDiscrepancy: jest.fn(),
    getDiscrepancyStats: jest.fn(),
    hasUnresolvedDiscrepancies: jest.fn(),
    bulkUpdateDiscrepancyStatus: jest.fn(),
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/fullReconciliationService.js",
  () => ({
    runFullReconciliation: jest.fn(),
    listReconciliationRuns: jest.fn(),
    getReconciliationRun: jest.fn(),
    getLatestReconciliationRun: jest.fn(),
    isReconciliationRunning: jest.fn(),
    getRunProgress: jest.fn(),
  })
);

// Mock remaining services that are re-exported from index.ts
jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/balanceCalculator.js",
  () => ({
    calculateStudentBalance: jest.fn(),
    calculateBenefactorBalance: jest.fn(),
    calculateInvoiceBalance: jest.fn(),
    balancesMatch: jest.fn(),
    getBalanceDifference: jest.fn(),
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/ledgerService.js",
  () => ({
    createLedgerEntry: jest.fn(),
    createVoidReversalEntry: jest.fn(),
    verifyLedgerChain: jest.fn(),
    getLedgerEntries: jest.fn(),
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/quickVerificationService.js",
  () => ({
    verifyBeforeTransaction: jest.fn(),
    verifyInvoiceBeforePayment: jest.fn(),
    checkBalanceWithoutBlocking: jest.fn(),
  })
);

jest.unstable_mockModule(
  "../../../../src/services/db/fahrschule/reconciliation/appointmentPricingService.js",
  () => ({
    verifyAppointmentPricing: jest.fn(),
    verifyAllAppointmentPricing: jest.fn(),
    verifyAppointmentPricingById: jest.fn(),
  })
);

// Import after mocking
const { listDiscrepancies, getDiscrepancy, updateDiscrepancy, getDiscrepancyStats } =
  (await import(
    "../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js"
  )) as any;

const {
  runFullReconciliation,
  listReconciliationRuns,
  getReconciliationRun,
  getLatestReconciliationRun,
  isReconciliationRunning,
  getRunProgress,
} = (await import(
  "../../../../src/services/db/fahrschule/reconciliation/fullReconciliationService.js"
)) as any;

// Import routes after mocking
const reconciliationRoutes = (
  await import("../../../../src/routes/fahrschule/reconciliationRoutes.js")
).default;

// Simple error handler middleware for tests
const testErrorHandler = (err: any, _req: any, res: any, _next: any) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || "Internal Server Error",
    details: err.details || {},
  });
};

describe("Reconciliation Routes Integration Tests", () => {
  let app: Express;

  beforeEach(() => {
    jest.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/reconciliation", reconciliationRoutes);
    app.use(testErrorHandler); // Add error handler
  });

  describe("GET /dashboard", () => {
    it("should return reconciliation dashboard stats", async () => {
      getDiscrepancyStats.mockResolvedValue({
        pending: 5,
        underReview: 2,
        resolvedToday: 10,
        totalUnresolved: 7,
        byEntityType: {
          STUDENT: 3,
          BENEFACTOR: 2,
          INVOICE: 2,
        },
        byDiscrepancyType: {
          BALANCE_MISMATCH: 5,
          INVOICE_BALANCE_MISMATCH: 2,
        },
      });

      getLatestReconciliationRun.mockResolvedValue({
        id: "run-1",
        status: ReconciliationRunStatus.COMPLETED,
        started_at: new Date(),
        completed_at: new Date(),
        entities_checked: 100,
        discrepancies_found: 5,
        triggered_by: "SCHEDULED",
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/reconciliation/dashboard")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty("discrepancies");
      expect(response.body.data).toHaveProperty("lastRun");
    });
  });

  describe("GET /discrepancies", () => {
    it("should return paginated discrepancies list", async () => {
      listDiscrepancies.mockResolvedValue({
        data: [
          {
            id: "disc-1",
            entity_type: DiscrepancyEntityType.STUDENT,
            entity_id: "student-123",
            discrepancy_type: DiscrepancyType.BALANCE_MISMATCH,
            stored_value: new Decimal(100),
            calculated_value: new Decimal(150),
            difference: new Decimal(50),
            status: DiscrepancyStatus.PENDING,
            detected_at: new Date(),
          },
        ],
        pagination: {
          page: 1,
          pageSize: 20,
          total: 1,
          totalPages: 1,
        },
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/reconciliation/discrepancies")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.pagination).toBeDefined();
    });

    it("should filter discrepancies by status", async () => {
      listDiscrepancies.mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });

      await request(app)
        .get("/api/v1/fahrschule/reconciliation/discrepancies?status=PENDING")
        .expect(200);

      expect(listDiscrepancies).toHaveBeenCalledWith(
        expect.objectContaining({ status: "PENDING" })
      );
    });

    it("should filter discrepancies by entity type", async () => {
      listDiscrepancies.mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });

      await request(app)
        .get("/api/v1/fahrschule/reconciliation/discrepancies?entityType=STUDENT")
        .expect(200);

      expect(listDiscrepancies).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: "STUDENT" })
      );
    });
  });

  describe("GET /discrepancies/:id", () => {
    it("should return a single discrepancy by ID", async () => {
      getDiscrepancy.mockResolvedValue({
        id: "disc-1",
        entity_type: DiscrepancyEntityType.STUDENT,
        entity_id: "student-123",
        discrepancy_type: DiscrepancyType.BALANCE_MISMATCH,
        stored_value: new Decimal(100),
        calculated_value: new Decimal(150),
        status: DiscrepancyStatus.PENDING,
        context_data: {
          breakdown: {
            invoiceTotal: "200",
            paymentTotal: "50",
          },
        },
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/reconciliation/discrepancies/disc-1")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("disc-1");
    });

    it("should return 404 for non-existent discrepancy", async () => {
      getDiscrepancy.mockResolvedValue(null);

      await request(app)
        .get("/api/v1/fahrschule/reconciliation/discrepancies/invalid-id")
        .expect(404);
    });
  });

  describe("PATCH /discrepancies/:id", () => {
    it("should update discrepancy status to RESOLVED", async () => {
      updateDiscrepancy.mockResolvedValue({
        id: "disc-1",
        status: DiscrepancyStatus.RESOLVED,
        resolution_notes: "Fixed by manual adjustment",
        resolved_by_id: "admin-123",
        resolved_at: new Date(),
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/reconciliation/discrepancies/disc-1")
        .send({
          status: "RESOLVED",
          resolutionNotes: "Fixed by manual adjustment",
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("RESOLVED");
    });

    it("should update discrepancy status to ACKNOWLEDGED", async () => {
      updateDiscrepancy.mockResolvedValue({
        id: "disc-1",
        status: DiscrepancyStatus.ACKNOWLEDGED,
        resolution_notes: "Known issue, legacy data",
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/reconciliation/discrepancies/disc-1")
        .send({
          status: "ACKNOWLEDGED",
          resolutionNotes: "Known issue, legacy data",
        })
        .expect(200);

      expect(response.body.data.status).toBe("ACKNOWLEDGED");
    });

    it("should update discrepancy status to UNDER_REVIEW", async () => {
      updateDiscrepancy.mockResolvedValue({
        id: "disc-1",
        status: DiscrepancyStatus.UNDER_REVIEW,
      });

      const response = await request(app)
        .patch("/api/v1/fahrschule/reconciliation/discrepancies/disc-1")
        .send({ status: "UNDER_REVIEW" })
        .expect(200);

      expect(response.body.data.status).toBe("UNDER_REVIEW");
    });
  });

  describe("POST /run", () => {
    it("should trigger a manual reconciliation run", async () => {
      isReconciliationRunning.mockResolvedValue({ running: false });
      runFullReconciliation.mockResolvedValue({
        id: "run-1",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        entities_checked: 0,
        discrepancies_found: 0,
        started_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
        triggered_by_id: "admin-123",
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(202);

      expect(response.body.success).toBe(true);
      expect(response.body.data.runId).toBe("run-1");
      expect(response.body.data.status).toBe(ReconciliationRunStatus.RUNNING);
      expect(runFullReconciliation).toHaveBeenCalledWith(
        ReconciliationTrigger.MANUAL,
        "admin-123"
      );
    });

    it("should handle reconciliation run failure", async () => {
      isReconciliationRunning.mockResolvedValue({ running: false });
      runFullReconciliation.mockRejectedValue(new Error("Database error"));

      await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(500);
    });
  });

  describe("POST /run - Duplicate Reconciliation Blocking", () => {
    it("should return 409 when a reconciliation is already running", async () => {
      isReconciliationRunning.mockResolvedValue({
        running: true,
        runId: "existing-run-123",
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain("alreadyRunning");
      expect(runFullReconciliation).not.toHaveBeenCalled();
    });

    it("should include existing run ID in 409 response details", async () => {
      isReconciliationRunning.mockResolvedValue({
        running: true,
        runId: "existing-run-456",
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.details).toHaveProperty("existingRunId", "existing-run-456");
      expect(runFullReconciliation).not.toHaveBeenCalled();
    });

    it("should allow new reconciliation when no run is active", async () => {
      isReconciliationRunning.mockResolvedValue({ running: false });
      runFullReconciliation.mockResolvedValue({
        id: "new-run-789",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        entities_checked: 0,
        discrepancies_found: 0,
        started_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
        triggered_by_id: "admin-123",
      });

      const response = await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(202);

      expect(response.body.success).toBe(true);
      expect(response.body.data.runId).toBe("new-run-789");
      expect(isReconciliationRunning).toHaveBeenCalled();
      expect(runFullReconciliation).toHaveBeenCalledWith(
        ReconciliationTrigger.MANUAL,
        "admin-123"
      );
    });

    it("should check isReconciliationRunning before starting a new run", async () => {
      isReconciliationRunning.mockResolvedValue({ running: false });
      runFullReconciliation.mockResolvedValue({
        id: "run-1",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        entities_checked: 0,
        discrepancies_found: 0,
        started_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
        triggered_by_id: "admin-123",
      });

      await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(202);

      // Verify isReconciliationRunning is called BEFORE runFullReconciliation
      const isRunningCallOrder = isReconciliationRunning.mock.invocationCallOrder[0];
      const runReconciliationCallOrder = runFullReconciliation.mock.invocationCallOrder[0];
      expect(isRunningCallOrder).toBeLessThan(runReconciliationCallOrder);
    });

    it("should prevent concurrent reconciliation requests", async () => {
      // First request - no running reconciliation
      isReconciliationRunning
        .mockResolvedValueOnce({ running: false })
        .mockResolvedValueOnce({ running: true, runId: "run-1" });

      runFullReconciliation.mockResolvedValue({
        id: "run-1",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.RUNNING,
        entities_checked: 0,
        discrepancies_found: 0,
        started_at: new Date(),
        triggered_by: ReconciliationTrigger.MANUAL,
        triggered_by_id: "admin-123",
      });

      // First request should succeed
      const firstResponse = await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(202);

      expect(firstResponse.body.success).toBe(true);

      // Second request should be blocked (simulating concurrent request)
      const secondResponse = await request(app)
        .post("/api/v1/fahrschule/reconciliation/run")
        .expect(409);

      expect(secondResponse.body.success).toBe(false);
      expect(secondResponse.body.message).toContain("alreadyRunning");
    });
  });

  describe("GET /runs", () => {
    it("should return paginated reconciliation runs", async () => {
      listReconciliationRuns.mockResolvedValue({
        data: [
          {
            id: "run-1",
            run_type: ReconciliationRunType.FULL,
            status: ReconciliationRunStatus.COMPLETED,
            entities_checked: 100,
            discrepancies_found: 2,
            started_at: new Date(),
          },
          {
            id: "run-2",
            run_type: ReconciliationRunType.FULL,
            status: ReconciliationRunStatus.COMPLETED_WITH_ERRORS,
            entities_checked: 95,
            discrepancies_found: 5,
            started_at: new Date(),
          },
        ],
        pagination: {
          page: 1,
          pageSize: 20,
          total: 2,
          totalPages: 1,
        },
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/reconciliation/runs")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
    });
  });

  describe("GET /runs/:id", () => {
    it("should return a single reconciliation run with summary", async () => {
      getReconciliationRun.mockResolvedValue({
        id: "run-1",
        run_type: ReconciliationRunType.FULL,
        status: ReconciliationRunStatus.COMPLETED,
        entities_checked: 150,
        discrepancies_found: 5,
        started_at: new Date(),
        completed_at: new Date(),
        duration_ms: 8500,
        summary: {
          students: { total: 100, checked: 100, discrepancies: 3 },
          benefactors: { total: 20, checked: 20, discrepancies: 1 },
          invoices: { total: 30, checked: 30, discrepancies: 1 },
        },
        discrepancies: [
          { id: "disc-1", entity_type: "STUDENT", status: "PENDING" },
        ],
      });

      const response = await request(app)
        .get("/api/v1/fahrschule/reconciliation/runs/run-1")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe("run-1");
      expect(response.body.data.summary).toBeDefined();
      expect(response.body.data.discrepancies).toBeDefined();
    });

    it("should return 404 for non-existent run", async () => {
      getReconciliationRun.mockResolvedValue(null);

      await request(app)
        .get("/api/v1/fahrschule/reconciliation/runs/invalid-id")
        .expect(404);
    });
  });
});
