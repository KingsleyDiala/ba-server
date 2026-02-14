import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Create mock functions that can be accessed from tests
const mockFindUniqueStudent = jest.fn();
const mockFindUniquePaymentMethod = jest.fn();
const mockFindManyInvoices = jest.fn();
const mockFindManyPaymentMethods = jest.fn();
const mockFindFirstCustomer = jest.fn();
const mockQueryRaw = jest.fn();
const mockTransaction = jest.fn();

// Mock prisma with transaction support
jest.unstable_mockModule("../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    trainingInvoice: {
      findMany: mockFindManyInvoices,
    },
    stripeCustomer: {
      findFirst: mockFindFirstCustomer,
    },
    stripePaymentMethod: {
      findMany: mockFindManyPaymentMethods,
      findFirst: jest.fn(),
      findUnique: mockFindUniquePaymentMethod,
    },
    stripeSepaBankAccount: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    student: {
      findUnique: mockFindUniqueStudent,
    },
    $transaction: mockTransaction,
    $queryRaw: mockQueryRaw,
  },
}));

// Mock Stripe services
const mockCreatePaymentIntent = jest.fn();
const mockGetStripeConfig = jest.fn().mockResolvedValue({
  enabled: true,
  testMode: true,
  publishableKey: "pk_test_123",
  terminalLocationId: null,
  feeAbsorbedBy: "company",
  applePayEnabled: true,
  googlePayEnabled: true,
  cardEnabled: true,
  sepaEnabled: true,
  klarnaEnabled: true,
  paypalEnabled: true,
});
jest.unstable_mockModule("../../../src/services/stripe/index.js", () => ({
  __esModule: true,
  getStripeConfig: mockGetStripeConfig,
  getPublishableKey: jest.fn(),
  clearStripeClientCache: jest.fn(),
  validateStripeEnabled: jest.fn(),
  isTestMode: jest.fn(),
  STRIPE_FEE_RATES: {
    card: { percentage: 1.5, fixed: 25 },
    sepa: { percentage: 0, fixed: 35 },
  },
  calculateStripeFee: jest.fn((amount, method) => {
    const rates = method === "sepa" ? { percentage: 0, fixed: 35 } : { percentage: 1.5, fixed: 25 };
    return Math.round((amount * rates.percentage) / 100) + rates.fixed;
  }),
  calculatePaymentAmounts: jest.fn((amount, method, absorbedBy) => ({
    invoiceAmount: amount,
    fee: absorbedBy === "student" ? 25 : 0,
    totalAmount: absorbedBy === "student" ? amount + 25 : amount,
  })),
  getOrCreateCustomerForStudent: jest.fn(),
  getOrCreateCustomerForBenefactor: jest.fn(),
  getCustomerForStudent: jest.fn(),
  createPaymentIntent: mockCreatePaymentIntent,
  createTerminalPaymentIntent: jest.fn(),
  createSetupIntent: jest.fn(),
  syncSetupIntentPaymentMethod: jest.fn(),
  createSepaSetupIntent: jest.fn(),
  syncSepaSetupIntentPaymentMethod: jest.fn(),
  createPaymentSheetParams: jest.fn(),
  getPaymentIntentById: jest.fn(),
  getPaymentIntentByStripeId: jest.fn(),
  cancelPaymentIntent: jest.fn(),
  updatePaymentIntentStatus: jest.fn(),
  linkPaymentIntentToRecord: jest.fn(),
  getPaymentIntentsForCustomer: jest.fn(),
  getPaymentIntentsForStudent: jest.fn(),
  createConnectionToken: jest.fn(),
  createTerminalLocation: jest.fn(),
  listTerminalLocations: jest.fn(),
  getTerminalLocation: jest.fn(),
  deleteTerminalLocation: jest.fn(),
  getTerminalConfig: jest.fn(),
  captureTerminalPayment: jest.fn(),
  cancelTerminalPayment: jest.fn(),
  createRefund: jest.fn(),
  getRefundById: jest.fn(),
  getRefundByStripeId: jest.fn(),
  getRefundsForPaymentIntent: jest.fn(),
  getRecentRefunds: jest.fn(),
  syncRefundStatus: jest.fn(),
  createPayNowLink: jest.fn(),
  createReusablePaymentLink: jest.fn(),
  getCheckoutSession: jest.fn(),
  linkCheckoutToPaymentIntent: jest.fn(),
  expireCheckoutSession: jest.fn(),
  deactivatePaymentLink: jest.fn(),
  verifyWebhookSignature: jest.fn(),
  processWebhookEvent: jest.fn(),
  getUnprocessedEvents: jest.fn(),
  retryWebhookEvent: jest.fn(),
}));

// Mock translation helpers with full error message support
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "de"),
  createResponseMessages: jest.fn(() => ({
    general: {
      operationCompleted: () => "Operation completed",
    },
    error: {
      stripe: {
        invoice_not_payable: ({ invoiceNumber, status }: any) =>
          `Invoice ${invoiceNumber} cannot be paid (status: ${status})`,
        invoice_already_fully_paid: ({ invoiceNumber }: any) =>
          `Invoice ${invoiceNumber} is already fully paid`,
        amount_mismatch: ({ requestedAmount, actualBalance }: any) =>
          `Payment amount (€${requestedAmount}) does not match the outstanding balance (€${actualBalance})`,
        balance_changed: () => "Invoice balance has changed. Please refresh and try again.",
        concurrent_payment: () =>
          "Another payment is currently being processed for this invoice(s). Please wait and try again.",
      },
    },
  })),
}));

// Mock crypto utils
jest.unstable_mockModule("../../../src/utils/crypto-utils.js", () => ({
  __esModule: true,
  encrypt: jest.fn(),
  decrypt: jest.fn(),
}));

// Import after mocking
const prisma = (await import("../../../src/prismaClient.js")).default as any;
const stripeServices = (await import("../../../src/services/stripe/index.js")) as any;
const {
  getPayableInvoicesEndpoint,
  getStudentPaymentMethodsEndpoint,
  payStudentInvoiceEndpoint,
} = await import("../../../src/controllers/stripe-controller.js");

describe("Stripe Student Payment Endpoints", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {},
      account: { id: "acc_123" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    mockNext = jest.fn();
  });

  // ============================================================
  // getPayableInvoicesEndpoint Tests
  // ============================================================
  describe("getPayableInvoicesEndpoint", () => {
    it("should return unpaid invoices for a student", async () => {
      const mockInvoices = [
        {
          id: "inv_1",
          invoice_number_formatted: "INV-2024-001",
          total_amount: new Decimal(150),
          amount_paid: new Decimal(50),
          balance_due: new Decimal(100),
          status: "SENT",
          issue_date: new Date("2024-01-15"),
          due_date: new Date("2024-02-15"),
          invoice_type: "TRAINING",
        },
        {
          id: "inv_2",
          invoice_number_formatted: "INV-2024-002",
          total_amount: new Decimal(200),
          amount_paid: new Decimal(0),
          balance_due: new Decimal(200),
          status: "OVERDUE",
          issue_date: new Date("2024-01-01"),
          due_date: new Date("2024-01-31"),
          invoice_type: "TRAINING",
        },
      ];

      mockFindManyInvoices.mockResolvedValue(mockInvoices);
      mockReq.params = { studentId: "student_123" };

      await getPayableInvoicesEndpoint(mockReq, mockRes, mockNext);

      expect(mockFindManyInvoices).toHaveBeenCalledWith({
        where: {
          student_id: "student_123",
          deleted_at: null,
          status: { in: ["SENT", "OVERDUE"] },
          balance_due: { gt: 0 },
        },
        select: expect.any(Object),
        orderBy: expect.any(Array),
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: expect.arrayContaining([
          expect.objectContaining({
            id: "inv_1",
            invoiceNumber: "INV-2024-001",
            balanceDue: 100,
          }),
          expect.objectContaining({
            id: "inv_2",
            invoiceNumber: "INV-2024-002",
            balanceDue: 200,
          }),
        ]),
        meta: {
          total: 2,
          totalBalance: 300,
        },
      });
    });

    it("should return empty array when no unpaid invoices", async () => {
      mockFindManyInvoices.mockResolvedValue([]);
      mockReq.params = { studentId: "student_123" };

      await getPayableInvoicesEndpoint(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [],
        meta: {
          total: 0,
          totalBalance: 0,
        },
      });
    });

    it("should throw error when studentId is missing", async () => {
      mockReq.params = {};

      await expect(
        getPayableInvoicesEndpoint(mockReq, mockRes, mockNext)
      ).rejects.toThrow("Student ID is required");
    });

    it("should order invoices by due date ascending", async () => {
      mockFindManyInvoices.mockResolvedValue([]);
      mockReq.params = { studentId: "student_123" };

      await getPayableInvoicesEndpoint(mockReq, mockRes, mockNext);

      expect(mockFindManyInvoices).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ due_date: "asc" }, { issue_date: "asc" }],
        })
      );
    });
  });

  // ============================================================
  // getStudentPaymentMethodsEndpoint Tests
  // ============================================================
  describe("getStudentPaymentMethodsEndpoint", () => {
    it("should return payment methods for a student with Stripe customer", async () => {
      const mockCustomer = { id: "cust_123", stripe_customer_id: "cus_abc" };
      const mockPaymentMethods = [
        {
          id: "pm_1",
          stripe_payment_method_id: "pm_abc",
          card_brand: "visa",
          card_last4: "4242",
          card_exp_month: 12,
          card_exp_year: 2025,
          is_default: true,
          created_at: new Date("2024-01-15"),
        },
        {
          id: "pm_2",
          stripe_payment_method_id: "pm_def",
          card_brand: "mastercard",
          card_last4: "5555",
          card_exp_month: 6,
          card_exp_year: 2026,
          is_default: false,
          created_at: new Date("2024-01-10"),
        },
      ];

      mockFindFirstCustomer.mockResolvedValue(mockCustomer);
      mockFindManyPaymentMethods.mockResolvedValue(mockPaymentMethods);
      mockReq.params = { studentId: "student_123" };

      await getStudentPaymentMethodsEndpoint(mockReq, mockRes, mockNext);

      expect(mockFindFirstCustomer).toHaveBeenCalledWith({
        where: { student_id: "student_123" },
      });

      expect(mockFindManyPaymentMethods).toHaveBeenCalledWith({
        where: {
          stripe_customer_id: "cust_123",
          is_active: true,
          removed_at: null,
        },
        select: expect.any(Object),
        orderBy: [{ is_default: "desc" }, { created_at: "desc" }],
      });

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          cards: expect.arrayContaining([
            expect.objectContaining({
              id: "pm_1",
              cardBrand: "visa",
              cardLast4: "4242",
            }),
          ]),
          sepaBankAccounts: expect.any(Array),
        },
      });
    });

    it("should return empty arrays when student has no Stripe customer", async () => {
      mockFindFirstCustomer.mockResolvedValue(null);
      mockReq.params = { studentId: "student_123" };

      await getStudentPaymentMethodsEndpoint(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: {
          cards: [],
          sepaBankAccounts: [],
        },
      });
    });

    it("should throw error when studentId is missing", async () => {
      mockReq.params = {};

      await expect(
        getStudentPaymentMethodsEndpoint(mockReq, mockRes, mockNext)
      ).rejects.toThrow("Student ID is required");
    });

    it("should only return active payment methods", async () => {
      mockFindFirstCustomer.mockResolvedValue({ id: "cust_123" });
      mockFindManyPaymentMethods.mockResolvedValue([]);
      mockReq.params = { studentId: "student_123" };

      await getStudentPaymentMethodsEndpoint(mockReq, mockRes, mockNext);

      expect(mockFindManyPaymentMethods).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_active: true,
            removed_at: null,
          }),
        })
      );
    });
  });

  // ============================================================
  // payStudentInvoiceEndpoint Tests
  // ============================================================
  describe("payStudentInvoiceEndpoint", () => {
    const validBody = {
      amount: 100,
      paymentMethodId: "pm_123",
      invoiceIds: ["inv_1", "inv_2"],
    };

    // Helper to setup transaction mock
    const setupTransactionMock = (
      txOverrides: {
        student?: any;
        paymentMethod?: any;
        invoices?: any[];
        queryRawError?: Error;
      } = {}
    ) => {
      // Default values
      const defaultStudent = {
        id: "student_123",
        first_name: "Max",
        last_name: "Mustermann",
        email: "max@test.com",
      };
      const defaultPaymentMethod = {
        id: "pm_123",
        stripe_payment_method_id: "pm_real_abc",
        stripe_customer: {
          id: "cust_123",
          student_id: "student_123",
        },
      };
      const defaultInvoices = [
        {
          id: "inv_1",
          invoice_number_formatted: "INV-001",
          balance_due: "50",
          status: "SENT",
        },
        {
          id: "inv_2",
          invoice_number_formatted: "INV-002",
          balance_due: "50",
          status: "SENT",
        },
      ];

      mockTransaction.mockImplementation(async (callback: any) => {
        // Create a transaction context mock
        // Use "key" in txOverrides to detect explicit null values (??  would treat null as falsy)
        const txContext = {
          student: {
            findUnique: jest.fn().mockResolvedValue(
              "student" in txOverrides ? txOverrides.student : defaultStudent
            ),
          },
          stripePaymentMethod: {
            findUnique: jest.fn().mockResolvedValue(
              "paymentMethod" in txOverrides
                ? txOverrides.paymentMethod
                : defaultPaymentMethod
            ),
          },
          $queryRaw: txOverrides.queryRawError
            ? jest.fn().mockRejectedValue(txOverrides.queryRawError)
            : jest.fn().mockResolvedValue(
                "invoices" in txOverrides
                  ? txOverrides.invoices
                  : defaultInvoices
              ),
        };
        return callback(txContext);
      });

      mockCreatePaymentIntent.mockResolvedValue({
        id: "spi_123",
        stripePaymentIntentId: "pi_abc",
        clientSecret: "pi_abc_secret_xyz",
        status: "requires_confirmation",
        amount: 100,
      });
    };

    describe("Basic Validation", () => {
      it("should throw error when studentId is missing", async () => {
        mockReq.params = {};
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Student ID is required");
      });

      it("should throw error when amount is missing", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { paymentMethodId: "pm_123", invoiceIds: ["inv_1"] };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Amount must be positive");
      });

      it("should throw error when amount is zero", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, amount: 0 };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Amount must be positive");
      });

      it("should throw error when amount is negative", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, amount: -50 };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Amount must be positive");
      });

      it("should throw error when amount is below minimum (€0.50)", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, amount: 0.25 };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Minimum payment amount is €0.50");
      });

      it("should throw error when paymentMethodId is missing", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { amount: 100, invoiceIds: ["inv_1"] };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Payment method ID is required");
      });

      it("should throw error when invoiceIds is missing", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { amount: 100, paymentMethodId: "pm_123" };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice IDs are required");
      });

      it("should throw error when invoiceIds is empty array", async () => {
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { amount: 100, paymentMethodId: "pm_123", invoiceIds: [] };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice IDs are required");
      });
    });

    describe("Entity Validation", () => {
      it("should throw error when student not found", async () => {
        setupTransactionMock({ student: null });
        mockReq.params = { studentId: "nonexistent" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Student not found");
      });

      it("should throw error when payment method not found", async () => {
        setupTransactionMock({ paymentMethod: null });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Payment method not found");
      });

      it("should throw error when payment method belongs to different customer", async () => {
        setupTransactionMock({
          paymentMethod: {
            id: "pm_123",
            stripe_payment_method_id: "pm_real_abc",
            stripe_customer: {
              id: "cust_456",
              student_id: "different_student",
            },
          },
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Payment method does not belong to this student");
      });

      it("should throw error when payment method has no stripe_customer", async () => {
        setupTransactionMock({
          paymentMethod: {
            id: "pm_123",
            stripe_payment_method_id: "pm_real_abc",
            stripe_customer: null,
          },
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Payment method does not belong to this student");
      });

      it("should throw error when some invoices not found", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "50",
              status: "SENT",
            },
            // inv_2 is missing
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow(/Invoice\(s\) not found: inv_2/);
      });
    });

    // ============================================================
    // EDGE CASE TESTS - Invoice Status Validation
    // ============================================================
    describe("Invoice Status Validation (Edge Cases)", () => {
      it("should reject already paid invoice (PAID status)", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "0",
              status: "PAID",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        // Client sends positive amount (stale data scenario - they don't know it's paid)
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 50 };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice INV-001 is already fully paid");
      });

      it("should reject VOID invoice", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100",
              status: "VOID",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"] };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice INV-001 cannot be paid (status: VOID)");
      });

      it("should reject DRAFT invoice", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100",
              status: "DRAFT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"] };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice INV-001 cannot be paid (status: DRAFT)");
      });

      it("should reject CANCELLED invoice", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100",
              status: "CANCELLED",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"] };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice INV-001 cannot be paid (status: CANCELLED)");
      });

      it("should reject invoice with zero balance even if status is SENT", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "0",
              status: "SENT", // Status not updated but balance is 0
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        // Client sends positive amount (stale data - they don't know balance is 0)
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 50 };

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice INV-001 is already fully paid");
      });

      it("should accept SENT status invoice", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100",
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"] };

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalled();
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });

      it("should accept OVERDUE status invoice", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100",
              status: "OVERDUE",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"] };

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalled();
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });

      it("should accept PARTIALLY_PAID status invoice", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "50",
              status: "PARTIALLY_PAID",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 50 };

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalled();
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });

      it("should reject if any invoice in batch has invalid status", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "50",
              status: "SENT",
            },
            {
              id: "inv_2",
              invoice_number_formatted: "INV-002",
              balance_due: "50",
              status: "VOID", // Invalid
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow("Invoice INV-002 cannot be paid (status: VOID)");
      });
    });

    // ============================================================
    // EDGE CASE TESTS - Amount Mismatch (Stale Data)
    // ============================================================
    describe("Amount Mismatch Validation (Stale Data)", () => {
      it("should reject when client amount is less than actual balance", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "150", // Actual: 150
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 100 }; // Client sent: 100

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow(
          "Payment amount (€100.00) does not match the outstanding balance (€150.00)"
        );
      });

      it("should reject when client amount is more than actual balance", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "75", // Actual: 75
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 100 }; // Client sent: 100

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow(
          "Payment amount (€100.00) does not match the outstanding balance (€75.00)"
        );
      });

      it("should reject when balance changed due to partial payment", async () => {
        // Simulates: User sees €100 balance, another payment of €30 comes in,
        // balance is now €70 but user tries to pay €100
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "70", // Was 100, now 70 after partial payment
              status: "PARTIALLY_PAID",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 100 }; // Stale amount

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow(
          "Payment amount (€100.00) does not match the outstanding balance (€70.00)"
        );
      });

      it("should accept amount within 1 cent tolerance", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100.005", // Floating point: 100.005
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 100.0 }; // Within tolerance

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalled();
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });

      it("should use calculated balance (not client amount) for payment intent", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100.00",
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, invoiceIds: ["inv_1"], amount: 100.0 };

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        // Should use 100 (calculated) not the client's amount
        expect(mockCreatePaymentIntent).toHaveBeenCalledWith(
          expect.objectContaining({
            amount: 100, // From DB, not client
          })
        );
      });

      it("should validate total for multiple invoices", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "60",
              status: "SENT",
            },
            {
              id: "inv_2",
              invoice_number_formatted: "INV-002",
              balance_due: "40", // Total: 100
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = { ...validBody, amount: 80 }; // Client sent wrong total

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow(
          "Payment amount (€80.00) does not match the outstanding balance (€100.00)"
        );
      });
    });

    // ============================================================
    // EDGE CASE TESTS - Concurrent Payment (Race Condition)
    // ============================================================
    describe("Concurrent Payment Protection (Race Condition)", () => {
      it("should reject when invoices are locked by another transaction", async () => {
        const lockError = new Error("could not obtain lock on row");
        (lockError as any).code = "55P03";

        setupTransactionMock({
          queryRawError: lockError,
        });

        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await expect(
          payStudentInvoiceEndpoint(mockReq, mockRes, mockNext)
        ).rejects.toThrow(
          "Another payment is currently being processed for this invoice(s). Please wait and try again."
        );
      });

      it("should use SERIALIZABLE isolation level", async () => {
        setupTransactionMock();
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockTransaction).toHaveBeenCalledWith(
          expect.any(Function),
          expect.objectContaining({
            isolationLevel: "Serializable",
          })
        );
      });

      it("should have reasonable timeout", async () => {
        setupTransactionMock();
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockTransaction).toHaveBeenCalledWith(
          expect.any(Function),
          expect.objectContaining({
            timeout: 10000, // 10 seconds
          })
        );
      });
    });

    // ============================================================
    // Success Cases
    // ============================================================
    describe("Successful Payment", () => {
      it("should create payment intent for valid request", async () => {
        setupTransactionMock();
        mockReq.params = { studentId: "student_123" };
        mockReq.body = validBody;

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalledWith({
          amount: 100, // From calculated balance
          paymentType: "ONLINE",
          studentId: "student_123",
          invoiceIds: ["inv_1", "inv_2"],
          paymentMethodId: "pm_real_abc",
          description: "Payment for invoices: INV-001, INV-002",
          setupFutureUsage: false,
        });

        expect(mockRes.status).toHaveBeenCalledWith(201);
        expect(mockRes.json).toHaveBeenCalledWith({
          success: true,
          message: expect.any(String),
          data: expect.objectContaining({
            paymentIntentId: "spi_123",
            stripePaymentIntentId: "pi_abc",
            clientSecret: "pi_abc_secret_xyz",
            amount: 100,
            totalInvoiceBalance: 100,
          }),
        });
      });

      it("should handle single invoice payment", async () => {
        setupTransactionMock({
          invoices: [
            {
              id: "inv_1",
              invoice_number_formatted: "INV-001",
              balance_due: "100",
              status: "SENT",
            },
          ],
        });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = {
          amount: 100,
          paymentMethodId: "pm_123",
          invoiceIds: ["inv_1"],
        };

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalledWith(
          expect.objectContaining({
            invoiceIds: ["inv_1"],
            description: "Payment for invoices: INV-001",
          })
        );
      });

      it("should handle many invoices in batch", async () => {
        const manyInvoices = Array.from({ length: 10 }, (_, i) => ({
          id: `inv_${i + 1}`,
          invoice_number_formatted: `INV-00${i + 1}`,
          balance_due: "10",
          status: "SENT",
        }));

        setupTransactionMock({ invoices: manyInvoices });
        mockReq.params = { studentId: "student_123" };
        mockReq.body = {
          amount: 100, // 10 invoices * 10 each
          paymentMethodId: "pm_123",
          invoiceIds: manyInvoices.map((inv) => inv.id),
        };

        await payStudentInvoiceEndpoint(mockReq, mockRes, mockNext);

        expect(mockCreatePaymentIntent).toHaveBeenCalledWith(
          expect.objectContaining({
            amount: 100,
            invoiceIds: manyInvoices.map((inv) => inv.id),
          })
        );
        expect(mockRes.status).toHaveBeenCalledWith(201);
      });
    });
  });
});
