/**
 * Credit Transaction Routes Integration Tests
 *
 * Tests the credit transaction API endpoints for:
 * - CRUD operations on credit transactions
 * - Permission-based access control
 * - Validation middleware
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

// Mock credit transaction controller
const mockGetCreditTransactions = jest.fn();
const mockGetCreditTransaction = jest.fn();
const mockCreateCreditTransaction = jest.fn();
const mockUpdateCreditTransaction = jest.fn();
const mockDeleteCreditTransactions = jest.fn();

jest.unstable_mockModule("../../../../src/controllers/fahrschule/creditTransactionController.js", () => ({
  __esModule: true,
  getCreditTransactions: mockGetCreditTransactions,
  getCreditTransaction: mockGetCreditTransaction,
  createCreditTransaction: mockCreateCreditTransaction,
  updateCreditTransaction: mockUpdateCreditTransaction,
  deleteCreditTransactions: mockDeleteCreditTransactions,
}));

// Mock validators
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/creditTransactionMiddleware.js",
  () => ({
    __esModule: true,
    createCreditTransactionValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    updateCreditTransactionValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
    deleteCreditTransactionValidatorMiddleware: jest.fn((req: any, res: any, next: any) => next()),
  })
);

// Mock validateExactFields
jest.unstable_mockModule(
  "../../../../src/middleware/validators/fahrschule/validateExactFields.js",
  () => ({
    __esModule: true,
    default: jest.fn(() => (req: any, res: any, next: any) => next()),
  })
);

// Track middleware calls
let authenticatedAccount: any = null;
let hasRequiredPermission = true;

// Mock authentication middleware
jest.unstable_mockModule("../../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: jest.fn((req: any, res: any, next: any) => {
    if (!authenticatedAccount) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    req.account = authenticatedAccount;
    next();
  }),
  requirePermissions: jest.fn(
    (...requiredPermissions: string[]) =>
      (req: any, res: any, next: any) => {
        if (!hasRequiredPermission) {
          return res.status(403).json({
            success: false,
            message: "Insufficient permissions",
            required: requiredPermissions,
          });
        }
        next();
      }
  ),
}));

// Import after mocks
let creditTransactionRouter: any;

describe("Credit Transaction Routes Integration Tests", () => {
  let app: express.Application;

  const mockTransaction = {
    id: "txn-1",
    student_id: "student-1",
    amount: 100,
    type: "TOP_UP",
    description: "Balance top up",
    created_at: new Date().toISOString(),
  };

  beforeAll(async () => {
    creditTransactionRouter = await import(
      "../../../../src/routes/fahrschule/creditTransactionRoutes.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset authentication state - default to admin with payment permissions
    authenticatedAccount = {
      id: "admin-account-id",
      entity_type: "ADMIN",
      entity_id: "test-admin-id",
      fahrschule_id: "test-fahrschule-id",
      permissions: ["MANAGE_PAYMENTS"],
    };
    hasRequiredPermission = true;

    // Set up express app
    app = express();
    app.use(express.json());
    app.use("/api/v1/fahrschule/credit-transactions", creditTransactionRouter.default);

    // Set up default mock implementations
    setupDefaultMocks();
  });

  function setupDefaultMocks() {
    mockGetCreditTransactions.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: [mockTransaction] })
    );
    mockGetCreditTransaction.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: mockTransaction })
    );
    mockCreateCreditTransaction.mockImplementation((req: any, res: any) =>
      res.status(201).json({ success: true, data: mockTransaction })
    );
    mockUpdateCreditTransaction.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, data: { ...mockTransaction, ...req.body } })
    );
    mockDeleteCreditTransactions.mockImplementation((req: any, res: any) =>
      res.status(200).json({ success: true, message: "Records deleted" })
    );
  }

  // ==========================================================================
  // GET /credit-transactions
  // ==========================================================================

  describe("GET /credit-transactions", () => {
    it("should return all credit transactions with 200 status", async () => {
      const response = await request(app).get("/api/v1/fahrschule/credit-transactions").expect(200);

      expect(response.body.success).toBe(true);
      expect(mockGetCreditTransactions).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      const response = await request(app).get("/api/v1/fahrschule/credit-transactions").expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Authentication required");
    });

    it("should return 403 when missing MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      const response = await request(app).get("/api/v1/fahrschule/credit-transactions").expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Insufficient permissions");
    });
  });

  // ==========================================================================
  // GET /credit-transactions/:id
  // ==========================================================================

  describe("GET /credit-transactions/:id", () => {
    it("should return single credit transaction with 200 status", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/credit-transactions/txn-1")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockGetCreditTransaction).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app).get("/api/v1/fahrschule/credit-transactions/txn-1").expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app).get("/api/v1/fahrschule/credit-transactions/txn-1").expect(403);
    });

    it("should return 404 when transaction not found", async () => {
      mockGetCreditTransaction.mockImplementation((req: any, res: any) =>
        res.status(404).json({ success: false, message: "Transaction not found" })
      );

      const response = await request(app)
        .get("/api/v1/fahrschule/credit-transactions/non-existent")
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  // ==========================================================================
  // POST /credit-transactions
  // ==========================================================================

  describe("POST /credit-transactions", () => {
    const validPayload = {
      student_id: "student-1",
      amount: 100,
      type: "TOP_UP",
      description: "Balance top up",
      payment_method_id: "pm-1",
    };

    it("should create credit transaction with 201 status", async () => {
      const response = await request(app)
        .post("/api/v1/fahrschule/credit-transactions")
        .send(validPayload)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(mockCreateCreditTransaction).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .post("/api/v1/fahrschule/credit-transactions")
        .send(validPayload)
        .expect(401);
    });

    it("should return 403 when missing MANAGE_PAYMENTS permission", async () => {
      hasRequiredPermission = false;

      await request(app)
        .post("/api/v1/fahrschule/credit-transactions")
        .send(validPayload)
        .expect(403);
    });

    it("should create transaction with benefactor_id", async () => {
      const payloadWithBenefactor = {
        ...validPayload,
        benefactor_id: "benefactor-1",
      };

      await request(app)
        .post("/api/v1/fahrschule/credit-transactions")
        .send(payloadWithBenefactor)
        .expect(201);

      expect(mockCreateCreditTransaction).toHaveBeenCalledTimes(1);
    });

    it("should create transaction with invoice_id", async () => {
      const payloadWithInvoice = {
        ...validPayload,
        invoice_id: "invoice-1",
        email_invoice: true,
      };

      await request(app)
        .post("/api/v1/fahrschule/credit-transactions")
        .send(payloadWithInvoice)
        .expect(201);
    });
  });

  // ==========================================================================
  // PATCH /credit-transactions/:id
  // ==========================================================================

  describe("PATCH /credit-transactions/:id", () => {
    const updatePayload = {
      amount: 150,
      description: "Updated description",
    };

    it("should update credit transaction with 200 status", async () => {
      const response = await request(app)
        .patch("/api/v1/fahrschule/credit-transactions/txn-1")
        .send(updatePayload)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockUpdateCreditTransaction).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .patch("/api/v1/fahrschule/credit-transactions/txn-1")
        .send(updatePayload)
        .expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app)
        .patch("/api/v1/fahrschule/credit-transactions/txn-1")
        .send(updatePayload)
        .expect(403);
    });

    it("should update transaction with archived_at", async () => {
      const archivePayload = {
        archived_at: new Date().toISOString(),
      };

      await request(app)
        .patch("/api/v1/fahrschule/credit-transactions/txn-1")
        .send(archivePayload)
        .expect(200);
    });
  });

  // ==========================================================================
  // DELETE /credit-transactions
  // ==========================================================================

  describe("DELETE /credit-transactions", () => {
    it("should delete credit transactions with 200 status", async () => {
      const response = await request(app)
        .delete("/api/v1/fahrschule/credit-transactions")
        .send({ ids: ["txn-1", "txn-2"] })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(mockDeleteCreditTransactions).toHaveBeenCalledTimes(1);
    });

    it("should return 401 when not authenticated", async () => {
      authenticatedAccount = null;

      await request(app)
        .delete("/api/v1/fahrschule/credit-transactions")
        .send({ ids: ["txn-1"] })
        .expect(401);
    });

    it("should return 403 when missing permission", async () => {
      hasRequiredPermission = false;

      await request(app)
        .delete("/api/v1/fahrschule/credit-transactions")
        .send({ ids: ["txn-1"] })
        .expect(403);
    });

    it("should delete single transaction", async () => {
      await request(app)
        .delete("/api/v1/fahrschule/credit-transactions")
        .send({ ids: ["txn-1"] })
        .expect(200);
    });
  });

  // ==========================================================================
  // Error Handling
  // ==========================================================================

  describe("Error Handling", () => {
    it("should handle controller errors gracefully", async () => {
      mockGetCreditTransactions.mockImplementation((req: any, res: any) =>
        res.status(500).json({ success: false, message: "Internal server error" })
      );

      const response = await request(app)
        .get("/api/v1/fahrschule/credit-transactions")
        .expect(500);

      expect(response.body.success).toBe(false);
    });

    it("should handle validation errors", async () => {
      mockCreateCreditTransaction.mockImplementation((req: any, res: any) =>
        res.status(400).json({ success: false, message: "Validation failed" })
      );

      const response = await request(app)
        .post("/api/v1/fahrschule/credit-transactions")
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });
});
