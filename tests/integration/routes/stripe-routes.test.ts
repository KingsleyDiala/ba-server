/**
 * Stripe Routes Integration Tests
 *
 * Tests the Stripe payment API endpoints for:
 * - Configuration management
 * - Customer management
 * - Payment intents
 * - Setup intents
 * - Terminal payments
 * - Refunds
 * - Webhooks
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

// ============================================================
// Mock Stripe Controller
// ============================================================

// Configuration
const mockGetConfig = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    data: {
      enabled: true,
      testMode: true,
      publishableKey: "pk_test_xxx",
      feeAbsorbedBy: "company",
      hasSecretKey: true,
      hasWebhookSecret: true,
    },
  })
);

const mockSaveConfig = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Configuration saved" })
);

const mockGetPublishableKeyEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { publishableKey: "pk_test_xxx" } })
);

// Customers
const mockGetOrCreateStudentCustomer = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { id: "cus_test123", email: "student@example.com" } })
);

const mockGetOrCreateBenefactorCustomer = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { id: "cus_test456", email: "benefactor@example.com" } })
);

const mockGetStudentCustomer = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { id: "cus_test123", email: "student@example.com" } })
);

// Payment Intents
const mockCreatePaymentIntentEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Payment intent created",
    data: {
      id: "pi_test123",
      clientSecret: "pi_test123_secret_xxx",
      status: "requires_payment_method",
    },
  })
);

const mockGetPaymentIntent = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    data: {
      id: "pi_test123",
      amount: 5000,
      status: "succeeded",
    },
  })
);

const mockCancelPaymentIntentEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Payment intent cancelled" })
);

const mockGetPaymentIntentRefunds = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);

// Setup Intents
const mockCreateSetupIntentEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Setup intent created",
    data: {
      id: "seti_test123",
      clientSecret: "seti_test123_secret_xxx",
    },
  })
);

const mockSyncSetupIntentEndpoint = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "Setup intent synced",
    data: { paymentMethodId: "pm_test123" },
  })
);

// SEPA Setup Intents
const mockCreateSepaSetupIntentEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "SEPA setup intent created",
    data: {
      id: "seti_sepa_test123",
      clientSecret: "seti_sepa_test123_secret_xxx",
    },
  })
);

const mockSyncSepaSetupIntentEndpoint = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    message: "SEPA setup intent synced",
    data: { bankAccountId: "ba_test123" },
  })
);

const mockDeleteSepaBankAccountEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "SEPA bank account deleted" })
);

// Terminal
const mockCreateTerminalConnectionToken = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { secret: "pst_test_xxx" } })
);

const mockCreateTerminalPaymentIntentEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Terminal payment intent created",
    data: { id: "pi_terminal_test123" },
  })
);

const mockCaptureTerminalPaymentEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Terminal payment captured" })
);

const mockCancelTerminalPaymentEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Terminal payment cancelled" })
);

const mockGetTerminalConfigEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { locationId: "tml_test123" } })
);

const mockCreateTerminalLocationEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Terminal location created",
    data: { id: "tml_new123" },
  })
);

const mockListTerminalLocationsEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [{ id: "tml_test123", display_name: "Main Office" }] })
);

// Refunds
const mockCreateRefundEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Refund created",
    data: { id: "re_test123", amount: 1000, status: "succeeded" },
  })
);

const mockGetRefund = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: { id: "re_test123", amount: 1000, status: "succeeded" } })
);

const mockGetRecentRefundsEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, data: [] })
);

// Payment Links
const mockCreatePayNowLinkEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Payment link created",
    data: { url: "https://checkout.stripe.com/pay/xxx" },
  })
);

const mockGetCheckoutSessionEndpoint = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    data: { id: "cs_test123", payment_status: "paid" },
  })
);

// Student Payments
const mockGetPayableInvoicesEndpoint = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    data: [],
    meta: { total: 0, totalBalance: 0 },
  })
);

const mockGetStudentPaymentMethodsEndpoint = jest.fn((req: any, res: any) =>
  res.json({
    success: true,
    data: { cards: [], sepaBankAccounts: [] },
  })
);

const mockCreatePaymentSheetEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Payment sheet created",
    data: {
      paymentIntent: "pi_test123",
      ephemeralKey: "ek_test123",
      customer: "cus_test123",
      publishableKey: "pk_test_xxx",
    },
  })
);

const mockPayStudentInvoiceEndpoint = jest.fn((req: any, res: any) =>
  res.status(201).json({
    success: true,
    message: "Invoice payment initiated",
    data: { paymentIntentId: "pi_test123" },
  })
);

const mockSetDefaultPaymentMethodEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Default payment method set" })
);

const mockDeletePaymentMethodEndpoint = jest.fn((req: any, res: any) =>
  res.json({ success: true, message: "Payment method deleted" })
);

// Webhooks
const mockHandleWebhook = jest.fn((req: any, res: any) =>
  res.json({ received: true, processed: true, eventId: "evt_test123", eventType: "payment_intent.succeeded" })
);

jest.unstable_mockModule("../../../src/controllers/stripe-controller.js", () => ({
  __esModule: true,
  // Configuration
  getConfig: mockGetConfig,
  saveConfig: mockSaveConfig,
  getPublishableKeyEndpoint: mockGetPublishableKeyEndpoint,
  // Customers
  getOrCreateStudentCustomer: mockGetOrCreateStudentCustomer,
  getOrCreateBenefactorCustomer: mockGetOrCreateBenefactorCustomer,
  getStudentCustomer: mockGetStudentCustomer,
  // Payment Intents
  createPaymentIntentEndpoint: mockCreatePaymentIntentEndpoint,
  getPaymentIntent: mockGetPaymentIntent,
  cancelPaymentIntentEndpoint: mockCancelPaymentIntentEndpoint,
  getPaymentIntentRefunds: mockGetPaymentIntentRefunds,
  // Setup Intents
  createSetupIntentEndpoint: mockCreateSetupIntentEndpoint,
  syncSetupIntentEndpoint: mockSyncSetupIntentEndpoint,
  // SEPA Setup Intents
  createSepaSetupIntentEndpoint: mockCreateSepaSetupIntentEndpoint,
  syncSepaSetupIntentEndpoint: mockSyncSepaSetupIntentEndpoint,
  deleteSepaBankAccountEndpoint: mockDeleteSepaBankAccountEndpoint,
  // Terminal
  createTerminalConnectionToken: mockCreateTerminalConnectionToken,
  createTerminalPaymentIntentEndpoint: mockCreateTerminalPaymentIntentEndpoint,
  captureTerminalPaymentEndpoint: mockCaptureTerminalPaymentEndpoint,
  cancelTerminalPaymentEndpoint: mockCancelTerminalPaymentEndpoint,
  getTerminalConfigEndpoint: mockGetTerminalConfigEndpoint,
  createTerminalLocationEndpoint: mockCreateTerminalLocationEndpoint,
  listTerminalLocationsEndpoint: mockListTerminalLocationsEndpoint,
  // Refunds
  createRefundEndpoint: mockCreateRefundEndpoint,
  getRefund: mockGetRefund,
  getRecentRefundsEndpoint: mockGetRecentRefundsEndpoint,
  // Payment Links
  createPayNowLinkEndpoint: mockCreatePayNowLinkEndpoint,
  getCheckoutSessionEndpoint: mockGetCheckoutSessionEndpoint,
  // Student Payments
  getPayableInvoicesEndpoint: mockGetPayableInvoicesEndpoint,
  getStudentPaymentMethodsEndpoint: mockGetStudentPaymentMethodsEndpoint,
  createPaymentSheetEndpoint: mockCreatePaymentSheetEndpoint,
  payStudentInvoiceEndpoint: mockPayStudentInvoiceEndpoint,
  setDefaultPaymentMethodEndpoint: mockSetDefaultPaymentMethodEndpoint,
  deletePaymentMethodEndpoint: mockDeletePaymentMethodEndpoint,
  // Webhooks
  handleWebhook: mockHandleWebhook,
  // Appointment Payment Status
  getAppointmentPaymentStatus: jest.fn((req: any, res: any) =>
    res.json({ success: true, data: { status: "unpaid" } })
  ),
}));

// ============================================================
// Mock Middleware
// ============================================================

// Control flags
let shouldAuthenticate = true;
let shouldHavePermission = true;
let isStripeEnabled = true;

const mockAuthenticateAccount = jest.fn((req: any, res: any, next: any) => {
  if (!shouldAuthenticate) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  req.account = { id: "account-123" };
  req.user = {
    id: "account-123",
    entity_type: "ADMIN",
    entity_id: "admin-123",
  };
  next();
});

const mockRequirePermissions = jest.fn((permission: string) => (req: any, res: any, next: any) => {
  if (!shouldHavePermission) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  next();
});

jest.unstable_mockModule("../../../src/middleware/account-auth-middleware.js", () => ({
  __esModule: true,
  authenticateAccount: mockAuthenticateAccount,
  requirePermissions: mockRequirePermissions,
}));

const mockRequireStripeEnabled = jest.fn((req: any, res: any, next: any) => {
  if (!isStripeEnabled) {
    return res.status(400).json({ success: false, message: "Stripe is not enabled" });
  }
  next();
});

jest.unstable_mockModule("../../../src/middleware/stripe-middleware.js", () => ({
  __esModule: true,
  requireStripeEnabled: mockRequireStripeEnabled,
}));

// Mock PERMISSIONS constant
jest.unstable_mockModule("../../../src/constants/rbac.js", () => ({
  __esModule: true,
  PERMISSIONS: {
    MANAGE_COMPANY_SETTINGS: "MANAGE_COMPANY_SETTINGS",
    MANAGE_PAYMENTS: "MANAGE_PAYMENTS",
  },
}));

describe("Stripe Routes Integration Tests", () => {
  let app: express.Express;
  let stripeRoutes: any;

  beforeAll(async () => {
    const routeModule = await import("../../../src/routes/stripe-routes.js");
    stripeRoutes = routeModule.default;

    app = express();
    app.use(express.json());
    app.use("/api/stripe", stripeRoutes);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    shouldAuthenticate = true;
    shouldHavePermission = true;
    isStripeEnabled = true;
  });

  // ============================================================
  // Authentication Tests
  // ============================================================

  describe("Authentication", () => {
    it("should return 401 for unauthenticated requests to protected routes", async () => {
      shouldAuthenticate = false;
      await request(app).get("/api/stripe/config").expect(401);
    });

    it("should allow authenticated requests", async () => {
      const response = await request(app).get("/api/stripe/config").expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  // ============================================================
  // Configuration Routes Tests
  // ============================================================

  describe("Configuration Routes", () => {
    describe("GET /api/stripe/config", () => {
      it("should get Stripe configuration", async () => {
        const response = await request(app).get("/api/stripe/config").expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("enabled");
        expect(response.body.data).toHaveProperty("testMode");
        expect(response.body.data).toHaveProperty("publishableKey");
        expect(mockGetConfig).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/config", () => {
      it("should save Stripe configuration with proper permissions", async () => {
        const configData = {
          enabled: true,
          testMode: true,
          publishableKey: "pk_test_newkey",
          secretKey: "sk_test_newkey",
        };

        const response = await request(app)
          .post("/api/stripe/config")
          .send(configData)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockSaveConfig).toHaveBeenCalled();
      });

      it("should return 403 without proper permissions", async () => {
        shouldHavePermission = false;

        await request(app)
          .post("/api/stripe/config")
          .send({ enabled: true })
          .expect(403);
      });
    });

    describe("GET /api/stripe/publishable-key", () => {
      it("should get publishable key when Stripe is enabled", async () => {
        const response = await request(app).get("/api/stripe/publishable-key").expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("publishableKey");
        expect(mockGetPublishableKeyEndpoint).toHaveBeenCalled();
      });

      it("should return 400 when Stripe is not enabled", async () => {
        isStripeEnabled = false;
        await request(app).get("/api/stripe/publishable-key").expect(400);
      });
    });
  });

  // ============================================================
  // Customer Routes Tests
  // ============================================================

  describe("Customer Routes", () => {
    describe("POST /api/stripe/customers/student/:studentId", () => {
      it("should get or create student customer", async () => {
        const response = await request(app)
          .post("/api/stripe/customers/student/student-123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("id");
        expect(mockGetOrCreateStudentCustomer).toHaveBeenCalled();
      });

      it("should pass studentId parameter correctly", async () => {
        await request(app).post("/api/stripe/customers/student/student-456");

        const call = mockGetOrCreateStudentCustomer.mock.calls[0];
        const req = call[0];
        expect(req.params.studentId).toBe("student-456");
      });
    });

    describe("GET /api/stripe/customers/student/:studentId", () => {
      it("should get student customer without creating", async () => {
        const response = await request(app)
          .get("/api/stripe/customers/student/student-123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetStudentCustomer).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/customers/benefactor/:benefactorId", () => {
      it("should get or create benefactor customer", async () => {
        const response = await request(app)
          .post("/api/stripe/customers/benefactor/benefactor-123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("id");
        expect(mockGetOrCreateBenefactorCustomer).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Payment Intent Routes Tests
  // ============================================================

  describe("Payment Intent Routes", () => {
    describe("POST /api/stripe/payment-intents", () => {
      it("should create payment intent", async () => {
        const paymentData = {
          amount: 5000,
          paymentType: "ONLINE",
          studentId: "student-123",
        };

        const response = await request(app)
          .post("/api/stripe/payment-intents")
          .send(paymentData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("clientSecret");
        expect(mockCreatePaymentIntentEndpoint).toHaveBeenCalled();
      });
    });

    describe("GET /api/stripe/payment-intents/:id", () => {
      it("should get payment intent by ID", async () => {
        const response = await request(app)
          .get("/api/stripe/payment-intents/pi_test123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetPaymentIntent).toHaveBeenCalled();
      });

      it("should pass payment intent ID correctly", async () => {
        await request(app).get("/api/stripe/payment-intents/pi_abc123");

        const call = mockGetPaymentIntent.mock.calls[0];
        const req = call[0];
        expect(req.params.id).toBe("pi_abc123");
      });
    });

    describe("POST /api/stripe/payment-intents/:id/cancel", () => {
      it("should cancel payment intent", async () => {
        const response = await request(app)
          .post("/api/stripe/payment-intents/pi_test123/cancel")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockCancelPaymentIntentEndpoint).toHaveBeenCalled();
      });
    });

    describe("GET /api/stripe/payment-intents/:id/refunds", () => {
      it("should get refunds for payment intent", async () => {
        const response = await request(app)
          .get("/api/stripe/payment-intents/pi_test123/refunds")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetPaymentIntentRefunds).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Setup Intent Routes Tests
  // ============================================================

  describe("Setup Intent Routes", () => {
    describe("POST /api/stripe/setup-intents", () => {
      it("should create setup intent", async () => {
        const setupData = {
          studentId: "student-123",
          consent: { given: true },
        };

        const response = await request(app)
          .post("/api/stripe/setup-intents")
          .send(setupData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("clientSecret");
        expect(mockCreateSetupIntentEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/setup-intents/:setupIntentId/sync", () => {
      it("should sync setup intent", async () => {
        const response = await request(app)
          .post("/api/stripe/setup-intents/seti_test123/sync")
          .send({ studentId: "student-123" })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockSyncSetupIntentEndpoint).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // SEPA Setup Intent Routes Tests
  // ============================================================

  describe("SEPA Setup Intent Routes", () => {
    describe("POST /api/stripe/sepa/setup-intents", () => {
      it("should create SEPA setup intent", async () => {
        const sepaData = {
          studentId: "student-123",
          accountHolderName: "John Doe",
          consent: { given: true },
        };

        const response = await request(app)
          .post("/api/stripe/sepa/setup-intents")
          .send(sepaData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(mockCreateSepaSetupIntentEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/sepa/setup-intents/:setupIntentId/sync", () => {
      it("should sync SEPA setup intent", async () => {
        const response = await request(app)
          .post("/api/stripe/sepa/setup-intents/seti_sepa_test123/sync")
          .send({ studentId: "student-123" })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockSyncSepaSetupIntentEndpoint).toHaveBeenCalled();
      });
    });

    describe("DELETE /api/stripe/sepa/bank-accounts/:bankAccountId", () => {
      it("should delete SEPA bank account", async () => {
        const response = await request(app)
          .delete("/api/stripe/sepa/bank-accounts/ba_test123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockDeleteSepaBankAccountEndpoint).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Terminal Routes Tests
  // ============================================================

  describe("Terminal Routes", () => {
    describe("POST /api/stripe/terminal/connection-token", () => {
      it("should create terminal connection token", async () => {
        const response = await request(app)
          .post("/api/stripe/terminal/connection-token")
          .send({})
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("secret");
        expect(mockCreateTerminalConnectionToken).toHaveBeenCalled();
      });
    });

    describe("GET /api/stripe/terminal/config", () => {
      it("should get terminal configuration", async () => {
        const response = await request(app)
          .get("/api/stripe/terminal/config")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetTerminalConfigEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/terminal/payment-intents", () => {
      it("should create terminal payment intent", async () => {
        const paymentData = {
          amount: 5000,
          studentId: "student-123",
        };

        const response = await request(app)
          .post("/api/stripe/terminal/payment-intents")
          .send(paymentData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(mockCreateTerminalPaymentIntentEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/terminal/payment-intents/:id/capture", () => {
      it("should capture terminal payment", async () => {
        const response = await request(app)
          .post("/api/stripe/terminal/payment-intents/pi_terminal_test123/capture")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockCaptureTerminalPaymentEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/terminal/payment-intents/:id/cancel", () => {
      it("should cancel terminal payment", async () => {
        const response = await request(app)
          .post("/api/stripe/terminal/payment-intents/pi_terminal_test123/cancel")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockCancelTerminalPaymentEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/terminal/locations", () => {
      it("should create terminal location with proper permissions", async () => {
        const locationData = {
          displayName: "Main Office",
          address: {
            line1: "123 Main St",
            city: "Berlin",
            country: "DE",
            postalCode: "10115",
          },
        };

        const response = await request(app)
          .post("/api/stripe/terminal/locations")
          .send(locationData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(mockCreateTerminalLocationEndpoint).toHaveBeenCalled();
      });

      it("should return 403 without MANAGE_COMPANY_SETTINGS permission", async () => {
        shouldHavePermission = false;

        await request(app)
          .post("/api/stripe/terminal/locations")
          .send({
            displayName: "Test Location",
            address: { line1: "123 St", city: "Berlin", country: "DE", postalCode: "10115" },
          })
          .expect(403);
      });
    });

    describe("GET /api/stripe/terminal/locations", () => {
      it("should list terminal locations", async () => {
        const response = await request(app)
          .get("/api/stripe/terminal/locations")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
        expect(mockListTerminalLocationsEndpoint).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Refund Routes Tests
  // ============================================================

  describe("Refund Routes", () => {
    describe("POST /api/stripe/refunds", () => {
      it("should create refund with proper permissions", async () => {
        const refundData = {
          paymentIntentId: "pi_test123",
          amount: 1000,
          reason: "requested_by_customer",
          destination: "CARD",
        };

        const response = await request(app)
          .post("/api/stripe/refunds")
          .send(refundData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("id");
        expect(mockCreateRefundEndpoint).toHaveBeenCalled();
      });

      it("should return 403 without MANAGE_PAYMENTS permission", async () => {
        shouldHavePermission = false;

        await request(app)
          .post("/api/stripe/refunds")
          .send({
            paymentIntentId: "pi_test123",
            destination: "CARD",
          })
          .expect(403);
      });
    });

    describe("GET /api/stripe/refunds", () => {
      it("should get recent refunds with proper permissions", async () => {
        const response = await request(app)
          .get("/api/stripe/refunds")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetRecentRefundsEndpoint).toHaveBeenCalled();
      });

      it("should return 403 without MANAGE_PAYMENTS permission for listing refunds", async () => {
        shouldHavePermission = false;

        await request(app).get("/api/stripe/refunds").expect(403);
      });

      it("should support limit query parameter", async () => {
        await request(app)
          .get("/api/stripe/refunds")
          .query({ limit: 10 });

        expect(mockGetRecentRefundsEndpoint).toHaveBeenCalled();
      });
    });

    describe("GET /api/stripe/refunds/:id", () => {
      it("should get refund by ID", async () => {
        const response = await request(app)
          .get("/api/stripe/refunds/re_test123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetRefund).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Payment Link Routes Tests
  // ============================================================

  describe("Payment Link Routes", () => {
    describe("POST /api/stripe/pay-now-links", () => {
      it("should create pay now link", async () => {
        const linkData = {
          amount: 10000,
          description: "Test payment",
          studentId: "student-123",
          successUrl: "https://example.com/success",
          cancelUrl: "https://example.com/cancel",
        };

        const response = await request(app)
          .post("/api/stripe/pay-now-links")
          .send(linkData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("url");
        expect(mockCreatePayNowLinkEndpoint).toHaveBeenCalled();
      });
    });

    describe("GET /api/stripe/checkout-sessions/:sessionId", () => {
      it("should get checkout session status", async () => {
        const response = await request(app)
          .get("/api/stripe/checkout-sessions/cs_test123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockGetCheckoutSessionEndpoint).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Student Payment Routes Tests
  // ============================================================

  describe("Student Payment Routes", () => {
    describe("GET /api/stripe/students/:studentId/invoices/payable", () => {
      it("should get payable invoices for student", async () => {
        const response = await request(app)
          .get("/api/stripe/students/student-123/invoices/payable")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body).toHaveProperty("data");
        expect(response.body).toHaveProperty("meta");
        expect(mockGetPayableInvoicesEndpoint).toHaveBeenCalled();
      });
    });

    describe("GET /api/stripe/students/:studentId/payment-methods", () => {
      it("should get saved payment methods for student", async () => {
        const response = await request(app)
          .get("/api/stripe/students/student-123/payment-methods")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("cards");
        expect(response.body.data).toHaveProperty("sepaBankAccounts");
        expect(mockGetStudentPaymentMethodsEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/students/:studentId/payment-sheet", () => {
      it("should create payment sheet params for mobile", async () => {
        const sheetData = {
          amount: 5000,
          invoiceIds: ["inv-123"],
          description: "Payment for invoice",
        };

        const response = await request(app)
          .post("/api/stripe/students/student-123/payment-sheet")
          .send(sheetData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(response.body.data).toHaveProperty("paymentIntent");
        expect(response.body.data).toHaveProperty("ephemeralKey");
        expect(mockCreatePaymentSheetEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/students/:studentId/pay-invoice", () => {
      it("should pay invoice with saved payment method", async () => {
        const paymentData = {
          invoiceIds: ["inv-123"],
          paymentMethodId: "pm-123",
          amount: 5000,
        };

        const response = await request(app)
          .post("/api/stripe/students/student-123/pay-invoice")
          .send(paymentData)
          .expect(201);

        expect(response.body.success).toBe(true);
        expect(mockPayStudentInvoiceEndpoint).toHaveBeenCalled();
      });
    });

    describe("POST /api/stripe/students/:studentId/default-payment-method", () => {
      it("should set default payment method for student", async () => {
        const response = await request(app)
          .post("/api/stripe/students/student-123/default-payment-method")
          .send({ paymentMethodId: "pm-123" })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockSetDefaultPaymentMethodEndpoint).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Payment Method Routes Tests
  // ============================================================

  describe("Payment Method Routes", () => {
    describe("DELETE /api/stripe/payment-methods/:paymentMethodId", () => {
      it("should delete payment method", async () => {
        const response = await request(app)
          .delete("/api/stripe/payment-methods/pm-123")
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(mockDeletePaymentMethodEndpoint).toHaveBeenCalled();
      });

      it("should pass paymentMethodId correctly", async () => {
        await request(app).delete("/api/stripe/payment-methods/pm-456");

        const call = mockDeletePaymentMethodEndpoint.mock.calls[0];
        const req = call[0];
        expect(req.params.paymentMethodId).toBe("pm-456");
      });
    });
  });

  // ============================================================
  // Webhook Routes Tests
  // ============================================================

  describe("Webhook Routes", () => {
    describe("POST /api/stripe/webhooks", () => {
      it("should handle webhook events", async () => {
        // Note: Webhook route doesn't require authentication
        shouldAuthenticate = false;

        const response = await request(app)
          .post("/api/stripe/webhooks")
          .set("stripe-signature", "test_signature")
          .send({ type: "payment_intent.succeeded" })
          .expect(200);

        expect(response.body).toHaveProperty("received", true);
        expect(mockHandleWebhook).toHaveBeenCalled();
      });
    });
  });

  // ============================================================
  // Stripe Enabled Middleware Tests
  // ============================================================

  describe("Stripe Enabled Middleware", () => {
    it("should block requests when Stripe is disabled", async () => {
      isStripeEnabled = false;

      // Try to access a route that requires Stripe to be enabled
      const response = await request(app)
        .get("/api/stripe/publishable-key")
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain("Stripe");
    });

    it("should allow requests when Stripe is enabled", async () => {
      isStripeEnabled = true;

      const response = await request(app)
        .get("/api/stripe/publishable-key")
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  // ============================================================
  // Response Format Tests
  // ============================================================

  describe("Response Format", () => {
    it("should return consistent success response format", async () => {
      const response = await request(app).get("/api/stripe/config").expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("data");
    });

    it("should return consistent error response format for auth errors", async () => {
      shouldAuthenticate = false;

      const response = await request(app).get("/api/stripe/config").expect(401);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });

    it("should return consistent error response format for permission errors", async () => {
      shouldHavePermission = false;

      const response = await request(app)
        .post("/api/stripe/config")
        .send({ enabled: true })
        .expect(403);

      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
    });
  });
});
