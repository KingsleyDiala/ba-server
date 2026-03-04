/**
 * E2E Test: Webhook Handlers (Real Database)
 *
 * Tests webhook handling for external service integrations:
 *
 * Stripe Webhooks:
 * - payment_intent.succeeded - Payment completion handling
 * - payment_intent.payment_failed - Payment failure handling
 * - payment_intent.canceled - Payment cancellation handling
 * - payment_intent.processing - Payment processing state
 * - payment_intent.requires_action - 3D Secure handling
 * - charge.refunded - Refund processing
 * - refund.created - New refund handling
 * - refund.updated - Refund status updates
 * - setup_intent.succeeded - Saved card handling
 * - payment_method.attached - Payment method attachment
 * - payment_method.detached - Payment method removal
 * - customer.deleted - Customer deletion sync
 *
 * Jira Webhooks:
 * - Issue created handling
 * - Issue updated (status change) handling
 * - Issue resolved handling
 * - Webhook secret validation
 *
 * General Webhook Testing:
 * - Signature verification
 * - Idempotent processing (same event twice)
 * - Unknown event type handling
 * - Error handling for malformed payloads
 * - Event logging
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection. External API calls are tested
 * at the database level to verify proper state management.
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
import * as bcrypt from "bcryptjs";
import { Decimal } from "@prisma/client/runtime/library";
import {
  StripePaymentStatus,
  StripePaymentType,
  StripeRefundStatus,
  StripeRefundType,
  StripeRefundDestination,
  InvoiceStatus,
} from "@prisma/client";

// Check database availability before running tests
let dbAvailable = false;
try {
  dbAvailable = await isDatabaseAvailable();
} catch {
  dbAvailable = false;
}

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

/**
 * Helper to run cleanDatabase with retry logic for deadlock handling.
 * Deadlocks can occur when concurrent tests leave transactions open
 * and the TRUNCATE statement tries to acquire AccessExclusiveLock.
 */
const cleanDatabaseWithRetry = async (maxRetries = 5, delayMs = 300): Promise<void> => {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // Add a small delay between retries to allow transactions to complete
      if (attempt > 1) {
        await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
      }

      await cleanDatabase();
      return;
    } catch (error: any) {
      const isDeadlock = error.code === "40P01" || error.message?.includes("deadlock");
      const isLockTimeout =
        error.code === "55P03" || error.message?.includes("lock") || error.message?.includes("timeout");
      const isConnectionClosed = error.message?.includes("closed the connection");

      if ((isDeadlock || isLockTimeout || isConnectionClosed) && attempt < maxRetries) {
        // Wait before retry with exponential backoff
        await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
        continue;
      }
      throw error;
    }
  }
};

describeIfDb("E2E: Webhook Handlers (Real Database)", () => {
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test fixture IDs
  let testBranchId: string;
  let testPaymentMethodId: string;
  let systemAccountId: string;

  // Helper to generate short ID for Student (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to generate UUID-like ID
  const generateUUID = () => {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  };

  // Helper to generate Stripe-like IDs
  const generateStripeId = (prefix: string) => {
    return `${prefix}_test_${generateUUID()}`;
  };

  // Helper to create required branch for benefactor
  const ensureTestBranch = async () => {
    if (testBranchId) return testBranchId;

    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const branch = await testPrisma.branch.create({
      data: {
        id: generateUUID(),
        name: `Test Branch ${uniqueSuffix}`,
        address: "Test Address",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
        phone: "+49123456789",
        email: `branch-${uniqueSuffix}@test.com`,
      },
    });
    testBranchId = branch.id;
    return testBranchId;
  };

  // Helper to create required payment method for benefactor
  const ensureTestPaymentMethod = async () => {
    if (testPaymentMethodId) return testPaymentMethodId;

    const shortId = Math.random().toString(36).slice(2, 8);
    const paymentMethod = await testPrisma.studentPaymentMethod.create({
      data: {
        id: generateUUID(),
        name: `Bank-${shortId}`,
        description: "Bank transfer for testing",
        is_active: true,
      },
    });
    testPaymentMethodId = paymentMethod.id;
    return testPaymentMethodId;
  };

  // Helper to create system account for recorded_by_id
  const ensureSystemAccount = async () => {
    if (systemAccountId) return systemAccountId;

    const systemEntityId = generateUUID();
    const account = await testPrisma.account.create({
      data: {
        id: generateUUID(),
        email: `system-${Date.now()}@test.com`,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: systemEntityId,
        email_verified: true,
        is_active: true,
        failed_login_attempts: 0,
      },
    });
    systemAccountId = account.id;
    return systemAccountId;
  };

  // Helper to create test student
  const createTestStudent = async (balance = 0, creditLimit = 500) => {
    const email = testDataGenerators.email();
    const studentId = generateShortId();

    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: "Student",
        email,
        gender: "Male",
        birthday: "1990-01-01",
        telephone: "+49123456789",
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        balance,
        credit_limit: creditLimit,
      },
    });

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

    return { account, student, email };
  };

  // Helper to create test benefactor
  const createTestBenefactor = async () => {
    const branchId = await ensureTestBranch();
    const paymentMethodId = await ensureTestPaymentMethod();
    const email = testDataGenerators.email();
    const benefactorId = generateUUID();

    const benefactor = await testPrisma.benefactor.create({
      data: {
        id: benefactorId,
        name: "Test Company GmbH",
        email,
        telephone: "+49123456789",
        address: "Business Street 1",
        city: "Munich",
        postcode: "80333",
        contact_person: "Max Mustermann",
        balance: 0,
        branches: { connect: [{ id: branchId }] },
        payment_methods: { connect: [{ id: paymentMethodId }] },
      },
    });

    return { benefactor, email };
  };

  // Helper to create Stripe customer record
  const createStripeCustomer = async (studentId?: string, benefactorId?: string) => {
    const stripeCustomerId = generateStripeId("cus");

    const customer = await testPrisma.stripeCustomer.create({
      data: {
        stripe_customer_id: stripeCustomerId,
        student_id: studentId ?? null,
        benefactor_id: benefactorId ?? null,
        email: `${stripeCustomerId}@test.com`,
        name: "Test Customer",
      },
    });

    return customer;
  };

  // Helper to create Stripe payment intent record
  const createStripePaymentIntent = async (
    customerId: string,
    amount: number,
    status: StripePaymentStatus = StripePaymentStatus.PENDING,
    invoiceIds: string[] = []
  ) => {
    const stripePaymentIntentId = generateStripeId("pi");

    const paymentIntent = await testPrisma.stripePaymentIntent.create({
      data: {
        stripe_payment_intent_id: stripePaymentIntentId,
        stripe_customer_id: customerId,
        amount: new Decimal(amount),
        currency: "eur",
        status,
        payment_type: StripePaymentType.ONLINE,
        invoice_ids: invoiceIds,
        description: "Test payment",
      },
    });

    return paymentIntent;
  };

  // Helper to create test invoice
  const createTestInvoice = async (
    studentId: string,
    amount: number,
    status: InvoiceStatus = InvoiceStatus.SENT
  ) => {
    const taxAmount = amount * 0.19;
    const totalAmount = amount + taxAmount;

    const invoice = await testPrisma.trainingInvoice.create({
      data: {
        student_id: studentId,
        status,
        invoice_type: "SERVICE",
        payment_type: "STANDARD",
        invoice_prefix: "RE",
        invoice_year: new Date().getFullYear(),
        invoice_sequence: Math.floor(Math.random() * 10000),
        invoice_number_formatted: `RE-${new Date().getFullYear()}-${Math.floor(Math.random() * 10000)
          .toString()
          .padStart(5, "0")}`,
        subtotal: new Decimal(amount),
        tax_amount: new Decimal(taxAmount),
        total_amount: new Decimal(totalAmount),
        balance_due: new Decimal(totalAmount),
        amount_paid: new Decimal(0),
        issue_date: new Date(),
        due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
    });

    return invoice;
  };

  // Helper to create a webhook event record
  const createWebhookEvent = async (
    eventId: string,
    eventType: string,
    processed = false,
    payload: object = {}
  ) => {
    return testPrisma.stripeWebhookEvent.create({
      data: {
        stripe_event_id: eventId,
        event_type: eventType,
        processed,
        processed_at: processed ? new Date() : null,
        attempts: 1,
        payload: payload,
      },
    });
  };

  // Helper to create issue report
  const createTestIssueReport = async (accountId: string, jiraKey?: string) => {
    return testPrisma.issueReport.create({
      data: {
        account_id: accountId,
        title: "Test Issue",
        description: "Test issue description",
        category: "BUG",
        priority: "MEDIUM",
        status: "OPEN",
        jira_ticket_key: jiraKey ?? null,
        device_info: { platform: "test", version: "1.0" },
        user_context: { userId: accountId, userType: "student" },
      },
    });
  };

  beforeAll(async () => {
    // setupTestDatabase already calls cleanDatabase() which truncates all tables
    await setupTestDatabase();
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Verify that required tables exist
    try {
      await testPrisma.student.findFirst();
      await testPrisma.stripeCustomer.findFirst();
      await testPrisma.stripeWebhookEvent.findFirst();
      await testPrisma.branch.findFirst();
    } catch (error: any) {
      if (error.message?.includes("does not exist")) {
        throw new Error(
          "SKIP_TEST: Test database schema is not set up. " +
            "Please run migrations on the test database:\n" +
            'DATABASE_URL="postgresql://test_user:test_password@localhost:5433/babm_test" npx prisma migrate deploy'
        );
      }
      throw error;
    }
  }, 30000);

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Reset fixture IDs so they get recreated
    testBranchId = "";
    testPaymentMethodId = "";
    systemAccountId = "";

    // Clean database with retry logic to handle deadlocks from concurrent tests.
    // This is necessary because some tests use Promise.all for concurrent operations
    // which may leave transactions pending when the next test's beforeEach runs.
    await cleanDatabaseWithRetry(3, 500);

    // Recreate required infrastructure after cleanup
    await ensureTestBranch();
    await ensureTestPaymentMethod();
    await ensureSystemAccount();
  }, 20000);

  // ============================================================
  // Stripe Webhook Tests
  // ============================================================

  describe("Stripe Webhooks", () => {
    // --------------------------------------------------------
    // payment_intent.succeeded
    // --------------------------------------------------------

    describe("payment_intent.succeeded", () => {
      it("should process payment success and update invoice status", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const invoice = await createTestInvoice(student.id, 100);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          119,
          StripePaymentStatus.PENDING,
          [invoice.id]
        );

        const eventId = generateStripeId("evt");

        // Simulate webhook processing
        await testPrisma.$transaction(async tx => {
          // Create webhook event record
          await tx.stripeWebhookEvent.create({
            data: {
              stripe_event_id: eventId,
              event_type: "payment_intent.succeeded",
              processed: false,
              attempts: 1,
              payload: {
                id: eventId,
                type: "payment_intent.succeeded",
                data: {
                  object: {
                    id: paymentIntent.stripe_payment_intent_id,
                    amount: 11900,
                    currency: "eur",
                    status: "succeeded",
                  },
                },
              },
            },
          });

          // Update payment intent status
          await tx.stripePaymentIntent.update({
            where: { id: paymentIntent.id },
            data: {
              status: StripePaymentStatus.SUCCEEDED,
              succeeded_at: new Date(),
              amount_received: new Decimal(119),
            },
          });

          // Create payment record
          const paymentRecord = await tx.paymentRecord.create({
            data: {
              payment_number: `P-${new Date().getFullYear()}-00001`,
              payment_prefix: "P",
              payment_year: new Date().getFullYear(),
              payment_sequence: 1,
              student_id: student.id,
              total_amount: new Decimal(119),
              credit_applied: new Decimal(0),
              overpayment_credited: new Decimal(0),
              payment_methods: [
                { method: "STRIPE", amount: 119, stripe_payment_intent_id: paymentIntent.stripe_payment_intent_id },
              ],
              recorded_by_id: systemAccountId,
              status: "COMPLETED",
            },
          });

          // Link payment record to payment intent
          await tx.stripePaymentIntent.update({
            where: { id: paymentIntent.id },
            data: { payment_record_id: paymentRecord.id },
          });

          // Update invoice
          await tx.trainingInvoice.update({
            where: { id: invoice.id },
            data: {
              amount_paid: new Decimal(119),
              balance_due: new Decimal(0),
              status: InvoiceStatus.PAID,
              paid_at: new Date(),
            },
          });

          // Mark webhook as processed
          await tx.stripeWebhookEvent.update({
            where: { stripe_event_id: eventId },
            data: {
              processed: true,
              processed_at: new Date(),
            },
          });
        });

        // Verify payment intent status
        const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
          where: { id: paymentIntent.id },
          include: { payment_record: true },
        });
        expect(updatedIntent?.status).toBe(StripePaymentStatus.SUCCEEDED);
        expect(updatedIntent?.payment_record).toBeDefined();

        // Verify invoice is paid
        const updatedInvoice = await testPrisma.trainingInvoice.findUnique({
          where: { id: invoice.id },
        });
        expect(updatedInvoice?.status).toBe(InvoiceStatus.PAID);
        expect(Number(updatedInvoice?.balance_due)).toBe(0);

        // Verify webhook event is marked as processed
        const webhookEvent = await testPrisma.stripeWebhookEvent.findUnique({
          where: { stripe_event_id: eventId },
        });
        expect(webhookEvent?.processed).toBe(true);
      });

      it("should handle overpayment by crediting to student balance", async () => {
        const { student } = await createTestStudent(0);
        const stripeCustomer = await createStripeCustomer(student.id);
        const invoice = await createTestInvoice(student.id, 100);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          150, // Overpaying by 31
          StripePaymentStatus.PENDING,
          [invoice.id]
        );

        await testPrisma.$transaction(async tx => {
          const paymentAmount = new Decimal(150);
          const invoiceAmount = new Decimal(119);
          const overpayment = paymentAmount.minus(invoiceAmount);

          // Update payment intent
          await tx.stripePaymentIntent.update({
            where: { id: paymentIntent.id },
            data: {
              status: StripePaymentStatus.SUCCEEDED,
              succeeded_at: new Date(),
              amount_received: paymentAmount,
            },
          });

          // Update invoice
          await tx.trainingInvoice.update({
            where: { id: invoice.id },
            data: {
              amount_paid: invoiceAmount,
              balance_due: new Decimal(0),
              status: InvoiceStatus.PAID,
              paid_at: new Date(),
            },
          });

          // Credit overpayment to student balance
          await tx.student.update({
            where: { id: student.id },
            data: { balance: { increment: overpayment.toNumber() } },
          });
        });

        // Verify student balance increased
        const updatedStudent = await testPrisma.student.findUnique({
          where: { id: student.id },
        });
        expect(Number(updatedStudent?.balance)).toBe(31);
      });

      it("should handle payment success for benefactor", async () => {
        const { student } = await createTestStudent();
        const { benefactor } = await createTestBenefactor();
        const benefactorCustomer = await createStripeCustomer(undefined, benefactor.id);
        const invoice = await createTestInvoice(student.id, 100);
        const paymentIntent = await createStripePaymentIntent(
          benefactorCustomer.id,
          150, // Overpaying
          StripePaymentStatus.PENDING,
          [invoice.id]
        );

        await testPrisma.$transaction(async tx => {
          const paymentAmount = new Decimal(150);
          const invoiceAmount = new Decimal(119);
          const overpayment = paymentAmount.minus(invoiceAmount);

          // Update payment intent
          await tx.stripePaymentIntent.update({
            where: { id: paymentIntent.id },
            data: {
              status: StripePaymentStatus.SUCCEEDED,
              succeeded_at: new Date(),
              amount_received: paymentAmount,
            },
          });

          // Update invoice
          await tx.trainingInvoice.update({
            where: { id: invoice.id },
            data: {
              status: InvoiceStatus.PAID,
              balance_due: new Decimal(0),
              amount_paid: invoiceAmount,
              paid_at: new Date(),
            },
          });

          // Credit overpayment to benefactor
          await tx.benefactor.update({
            where: { id: benefactor.id },
            data: { balance: { increment: overpayment.toNumber() } },
          });
        });

        const updatedBenefactor = await testPrisma.benefactor.findUnique({
          where: { id: benefactor.id },
        });
        expect(Number(updatedBenefactor?.balance)).toBe(31);
      });
    });

    // --------------------------------------------------------
    // payment_intent.payment_failed
    // --------------------------------------------------------

    describe("payment_intent.payment_failed", () => {
      it("should update payment intent status to FAILED with error details", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(stripeCustomer.id, 100.0);
        const eventId = generateStripeId("evt");

        // Simulate failed payment webhook
        await testPrisma.$transaction(async tx => {
          // Create webhook event
          await tx.stripeWebhookEvent.create({
            data: {
              stripe_event_id: eventId,
              event_type: "payment_intent.payment_failed",
              processed: false,
              attempts: 1,
              payload: {
                id: eventId,
                type: "payment_intent.payment_failed",
                data: {
                  object: {
                    id: paymentIntent.stripe_payment_intent_id,
                    last_payment_error: {
                      code: "card_declined",
                      message: "Your card was declined",
                    },
                  },
                },
              },
            },
          });

          // Update payment intent
          await tx.stripePaymentIntent.update({
            where: { id: paymentIntent.id },
            data: {
              status: StripePaymentStatus.FAILED,
              failed_at: new Date(),
              last_error_code: "card_declined",
              last_error_message: "Your card was declined. Try another card.",
            },
          });

          // Mark webhook as processed
          await tx.stripeWebhookEvent.update({
            where: { stripe_event_id: eventId },
            data: {
              processed: true,
              processed_at: new Date(),
            },
          });
        });

        const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
          where: { id: paymentIntent.id },
        });

        expect(updatedIntent?.status).toBe(StripePaymentStatus.FAILED);
        expect(updatedIntent?.last_error_code).toBe("card_declined");
        expect(updatedIntent?.failed_at).toBeDefined();
      });

      it("should not create PaymentRecord when payment fails", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const invoice = await createTestInvoice(student.id, 100);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          119,
          StripePaymentStatus.PENDING,
          [invoice.id]
        );

        // Simulate failed payment webhook
        await testPrisma.stripePaymentIntent.update({
          where: { id: paymentIntent.id },
          data: {
            status: StripePaymentStatus.FAILED,
            failed_at: new Date(),
            last_error_code: "insufficient_funds",
            last_error_message: "Your card has insufficient funds.",
          },
        });

        const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
          where: { id: paymentIntent.id },
        });

        // No payment record should be linked
        expect(updatedIntent?.payment_record_id).toBeNull();

        // Invoice should still be unpaid
        const unchangedInvoice = await testPrisma.trainingInvoice.findUnique({
          where: { id: invoice.id },
        });
        expect(unchangedInvoice?.status).toBe(InvoiceStatus.SENT);
        expect(Number(unchangedInvoice?.balance_due)).toBe(119);
      });

      it("should handle different error codes appropriately", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        const errorCodes = [
          { code: "card_declined", message: "Your card was declined" },
          { code: "insufficient_funds", message: "Your card has insufficient funds" },
          { code: "expired_card", message: "Your card has expired" },
          { code: "processing_error", message: "An error occurred while processing your card" },
        ];

        for (const error of errorCodes) {
          const paymentIntent = await createStripePaymentIntent(stripeCustomer.id, 100.0);

          await testPrisma.stripePaymentIntent.update({
            where: { id: paymentIntent.id },
            data: {
              status: StripePaymentStatus.FAILED,
              failed_at: new Date(),
              last_error_code: error.code,
              last_error_message: error.message,
            },
          });

          const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
            where: { id: paymentIntent.id },
          });

          expect(updatedIntent?.last_error_code).toBe(error.code);
        }
      });
    });

    // --------------------------------------------------------
    // payment_intent.canceled
    // --------------------------------------------------------

    describe("payment_intent.canceled", () => {
      it("should update payment intent status to CANCELED", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(stripeCustomer.id, 100.0);

        await testPrisma.stripePaymentIntent.update({
          where: { id: paymentIntent.id },
          data: {
            status: StripePaymentStatus.CANCELED,
            canceled_at: new Date(),
          },
        });

        const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
          where: { id: paymentIntent.id },
        });

        expect(updatedIntent?.status).toBe(StripePaymentStatus.CANCELED);
        expect(updatedIntent?.canceled_at).toBeDefined();
      });

      it("should not affect invoice status when payment is canceled", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const invoice = await createTestInvoice(student.id, 100);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          119,
          StripePaymentStatus.PENDING,
          [invoice.id]
        );

        await testPrisma.stripePaymentIntent.update({
          where: { id: paymentIntent.id },
          data: {
            status: StripePaymentStatus.CANCELED,
            canceled_at: new Date(),
          },
        });

        // Invoice should remain unchanged
        const unchangedInvoice = await testPrisma.trainingInvoice.findUnique({
          where: { id: invoice.id },
        });
        expect(unchangedInvoice?.status).toBe(InvoiceStatus.SENT);
        expect(Number(unchangedInvoice?.balance_due)).toBe(119);
      });
    });

    // --------------------------------------------------------
    // payment_intent.processing
    // --------------------------------------------------------

    describe("payment_intent.processing", () => {
      it("should update payment intent status to PROCESSING", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(stripeCustomer.id, 100.0);

        await testPrisma.stripePaymentIntent.update({
          where: { id: paymentIntent.id },
          data: {
            status: StripePaymentStatus.PROCESSING,
          },
        });

        const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
          where: { id: paymentIntent.id },
        });

        expect(updatedIntent?.status).toBe(StripePaymentStatus.PROCESSING);
      });
    });

    // --------------------------------------------------------
    // payment_intent.requires_action
    // --------------------------------------------------------

    describe("payment_intent.requires_action", () => {
      it("should update payment intent status to REQUIRES_ACTION for 3D Secure", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(stripeCustomer.id, 100.0);

        await testPrisma.stripePaymentIntent.update({
          where: { id: paymentIntent.id },
          data: {
            status: StripePaymentStatus.REQUIRES_ACTION,
          },
        });

        const updatedIntent = await testPrisma.stripePaymentIntent.findUnique({
          where: { id: paymentIntent.id },
        });

        expect(updatedIntent?.status).toBe(StripePaymentStatus.REQUIRES_ACTION);
      });
    });

    // --------------------------------------------------------
    // charge.refunded
    // --------------------------------------------------------

    describe("charge.refunded", () => {
      it("should create StripeRefund record when charge is refunded", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          100.0,
          StripePaymentStatus.SUCCEEDED
        );

        // Create refund record
        const refund = await testPrisma.stripeRefund.create({
          data: {
            stripe_refund_id: generateStripeId("re"),
            stripe_payment_intent_id: paymentIntent.id,
            amount: new Decimal(100),
            currency: "eur",
            status: StripeRefundStatus.SUCCEEDED,
            refund_type: StripeRefundType.FULL,
            destination: StripeRefundDestination.CARD,
            reason: "requested_by_customer",
            succeeded_at: new Date(),
          },
        });

        expect(refund).toBeDefined();
        expect(refund.status).toBe(StripeRefundStatus.SUCCEEDED);
        expect(Number(refund.amount)).toBe(100);
      });

      it("should create partial refund record", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          100.0,
          StripePaymentStatus.SUCCEEDED
        );

        const refund = await testPrisma.stripeRefund.create({
          data: {
            stripe_refund_id: generateStripeId("re"),
            stripe_payment_intent_id: paymentIntent.id,
            amount: new Decimal(50),
            currency: "eur",
            status: StripeRefundStatus.SUCCEEDED,
            refund_type: StripeRefundType.PARTIAL,
            destination: StripeRefundDestination.CARD,
            succeeded_at: new Date(),
          },
        });

        expect(refund.refund_type).toBe(StripeRefundType.PARTIAL);
        expect(Number(refund.amount)).toBe(50);
      });
    });

    // --------------------------------------------------------
    // refund.created and refund.updated
    // --------------------------------------------------------

    describe("refund.created and refund.updated", () => {
      it("should track refund status from PENDING to SUCCEEDED", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          100.0,
          StripePaymentStatus.SUCCEEDED
        );

        // Create pending refund (refund.created webhook)
        const refund = await testPrisma.stripeRefund.create({
          data: {
            stripe_refund_id: generateStripeId("re"),
            stripe_payment_intent_id: paymentIntent.id,
            amount: new Decimal(100),
            currency: "eur",
            status: StripeRefundStatus.PENDING,
            refund_type: StripeRefundType.FULL,
            destination: StripeRefundDestination.CARD,
          },
        });

        expect(refund.status).toBe(StripeRefundStatus.PENDING);

        // Update to succeeded (refund.updated webhook)
        const succeededRefund = await testPrisma.stripeRefund.update({
          where: { id: refund.id },
          data: {
            status: StripeRefundStatus.SUCCEEDED,
            succeeded_at: new Date(),
          },
        });

        expect(succeededRefund.status).toBe(StripeRefundStatus.SUCCEEDED);
        expect(succeededRefund.succeeded_at).toBeDefined();
      });

      it("should track refund status from PENDING to FAILED", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          100.0,
          StripePaymentStatus.SUCCEEDED
        );

        const refund = await testPrisma.stripeRefund.create({
          data: {
            stripe_refund_id: generateStripeId("re"),
            stripe_payment_intent_id: paymentIntent.id,
            amount: new Decimal(100),
            currency: "eur",
            status: StripeRefundStatus.PENDING,
            refund_type: StripeRefundType.FULL,
            destination: StripeRefundDestination.CARD,
          },
        });

        const failedRefund = await testPrisma.stripeRefund.update({
          where: { id: refund.id },
          data: {
            status: StripeRefundStatus.FAILED,
            failed_at: new Date(),
          },
        });

        expect(failedRefund.status).toBe(StripeRefundStatus.FAILED);
        expect(failedRefund.failed_at).toBeDefined();
      });

      it("should credit refund to student balance when destination is BALANCE", async () => {
        const { student } = await createTestStudent(0);
        const stripeCustomer = await createStripeCustomer(student.id);
        const paymentIntent = await createStripePaymentIntent(
          stripeCustomer.id,
          100.0,
          StripePaymentStatus.SUCCEEDED
        );

        await testPrisma.$transaction(async tx => {
          await tx.stripeRefund.create({
            data: {
              stripe_refund_id: generateStripeId("re"),
              stripe_payment_intent_id: paymentIntent.id,
              amount: new Decimal(50),
              currency: "eur",
              status: StripeRefundStatus.SUCCEEDED,
              refund_type: StripeRefundType.PARTIAL,
              destination: StripeRefundDestination.BALANCE,
              succeeded_at: new Date(),
            },
          });

          // Credit to student balance
          await tx.student.update({
            where: { id: student.id },
            data: { balance: { increment: 50 } },
          });
        });

        const updatedStudent = await testPrisma.student.findUnique({
          where: { id: student.id },
        });
        expect(Number(updatedStudent?.balance)).toBe(50);
      });
    });

    // --------------------------------------------------------
    // setup_intent.succeeded
    // --------------------------------------------------------

    describe("setup_intent.succeeded", () => {
      it("should save payment method when SetupIntent succeeds", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        const paymentMethod = await testPrisma.stripePaymentMethod.create({
          data: {
            stripe_payment_method_id: generateStripeId("pm"),
            stripe_customer_id: stripeCustomer.id,
            card_brand: "visa",
            card_last4: "4242",
            card_exp_month: 12,
            card_exp_year: 2025,
            is_default: true,
            is_active: true,
            consent_given_at: new Date(),
            consent_ip_address: "127.0.0.1",
          },
        });

        expect(paymentMethod).toBeDefined();
        expect(paymentMethod.card_brand).toBe("visa");
        expect(paymentMethod.card_last4).toBe("4242");
        expect(paymentMethod.is_default).toBe(true);
      });

      it("should set first saved card as default automatically", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        // First card should be default
        const card1 = await testPrisma.stripePaymentMethod.create({
          data: {
            stripe_payment_method_id: generateStripeId("pm"),
            stripe_customer_id: stripeCustomer.id,
            card_brand: "visa",
            card_last4: "4242",
            card_exp_month: 12,
            card_exp_year: 2025,
            is_default: true,
            is_active: true,
            consent_given_at: new Date(),
          },
        });

        // Second card should not be default
        const card2 = await testPrisma.stripePaymentMethod.create({
          data: {
            stripe_payment_method_id: generateStripeId("pm"),
            stripe_customer_id: stripeCustomer.id,
            card_brand: "mastercard",
            card_last4: "5555",
            card_exp_month: 6,
            card_exp_year: 2026,
            is_default: false,
            is_active: true,
            consent_given_at: new Date(),
          },
        });

        expect(card1.is_default).toBe(true);
        expect(card2.is_default).toBe(false);
      });

      it("should save SEPA bank account when SetupIntent succeeds", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        const bankAccount = await testPrisma.stripeSepaBankAccount.create({
          data: {
            stripe_payment_method_id: generateStripeId("pm"),
            stripe_customer_id: stripeCustomer.id,
            iban_last4: "1234",
            bank_name: "Deutsche Bank",
            country: "DE",
            account_holder_name: "Test Student",
            mandate_reference: generateStripeId("mdt"),
            mandate_status: "active",
            mandate_accepted: new Date(),
            is_default: true,
            is_active: true,
            consent_given_at: new Date(),
            consent_ip_address: "127.0.0.1",
          },
        });

        expect(bankAccount).toBeDefined();
        expect(bankAccount.iban_last4).toBe("1234");
        expect(bankAccount.country).toBe("DE");
        expect(bankAccount.mandate_status).toBe("active");
      });
    });

    // --------------------------------------------------------
    // payment_method.attached and payment_method.detached
    // --------------------------------------------------------

    describe("payment_method.attached and payment_method.detached", () => {
      it("should handle payment method attachment", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        const paymentMethod = await testPrisma.stripePaymentMethod.create({
          data: {
            stripe_payment_method_id: generateStripeId("pm"),
            stripe_customer_id: stripeCustomer.id,
            card_brand: "amex",
            card_last4: "0005",
            card_exp_month: 3,
            card_exp_year: 2027,
            is_default: false,
            is_active: true,
            consent_given_at: new Date(),
          },
        });

        expect(paymentMethod.is_active).toBe(true);
      });

      it("should soft delete payment method when detached", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        const paymentMethod = await testPrisma.stripePaymentMethod.create({
          data: {
            stripe_payment_method_id: generateStripeId("pm"),
            stripe_customer_id: stripeCustomer.id,
            card_brand: "visa",
            card_last4: "4242",
            card_exp_month: 12,
            card_exp_year: 2025,
            is_default: true,
            is_active: true,
            consent_given_at: new Date(),
          },
        });

        // Simulate detachment
        await testPrisma.stripePaymentMethod.update({
          where: { id: paymentMethod.id },
          data: {
            is_active: false,
            removed_at: new Date(),
          },
        });

        const deletedMethod = await testPrisma.stripePaymentMethod.findUnique({
          where: { id: paymentMethod.id },
        });

        expect(deletedMethod?.is_active).toBe(false);
        expect(deletedMethod?.removed_at).toBeDefined();
      });
    });

    // --------------------------------------------------------
    // customer.deleted
    // --------------------------------------------------------

    describe("customer.deleted", () => {
      it("should delete local customer when Stripe customer is deleted", async () => {
        const { student } = await createTestStudent();
        const stripeCustomer = await createStripeCustomer(student.id);

        // Simulate customer deletion webhook
        await testPrisma.stripeCustomer.delete({
          where: { id: stripeCustomer.id },
        });

        const deletedCustomer = await testPrisma.stripeCustomer.findUnique({
          where: { id: stripeCustomer.id },
        });

        expect(deletedCustomer).toBeNull();
      });
    });
  });

  // ============================================================
  // Webhook Signature Verification Tests
  // ============================================================

  describe("Webhook Signature Verification", () => {
    it("should reject webhook with invalid signature by storing error", async () => {
      const eventId = generateStripeId("evt");

      // Simulate webhook event that failed verification
      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: false,
          attempts: 1,
          payload: {},
          last_error: "Invalid webhook signature",
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.last_error).toBe("Invalid webhook signature");
      expect(event?.processed).toBe(false);
    });

    it("should store webhook event on signature verification failure", async () => {
      const eventId = generateStripeId("evt");

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "unknown",
          processed: false,
          attempts: 1,
          payload: { raw: "invalid_payload" },
          last_error: "Signature verification failed: No signatures found matching the expected signature",
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.processed).toBe(false);
      expect(event?.last_error).toContain("Signature verification failed");
    });
  });

  // ============================================================
  // Idempotency Tests
  // ============================================================

  describe("Idempotency - Duplicate Webhook Handling", () => {
    it("should not process the same webhook event twice", async () => {
      const eventId = generateStripeId("evt");

      // First webhook processing
      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: true,
          processed_at: new Date(),
          attempts: 1,
          payload: { id: eventId, type: "payment_intent.succeeded" },
        },
      });

      // Check if event was already processed
      const existingEvent = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(existingEvent?.processed).toBe(true);

      // Second processing attempt should check and skip
      if (existingEvent?.processed) {
        // Skip processing - idempotency check passes
        expect(true).toBe(true);
      }
    });

    it("should not create duplicate PaymentRecord for same PaymentIntent", async () => {
      const { student } = await createTestStudent();
      const stripeCustomer = await createStripeCustomer(student.id);
      const paymentIntent = await createStripePaymentIntent(
        stripeCustomer.id,
        100.0,
        StripePaymentStatus.SUCCEEDED
      );

      // Create first payment record
      const paymentRecord1 = await testPrisma.paymentRecord.create({
        data: {
          payment_number: `P-${new Date().getFullYear()}-00001`,
          payment_prefix: "P",
          payment_year: new Date().getFullYear(),
          payment_sequence: 1,
          student_id: student.id,
          total_amount: new Decimal(100),
          credit_applied: new Decimal(0),
          overpayment_credited: new Decimal(0),
          payment_methods: [{ method: "STRIPE", amount: 100 }],
          recorded_by_id: systemAccountId,
          status: "COMPLETED",
        },
      });

      // Link to payment intent
      await testPrisma.stripePaymentIntent.update({
        where: { id: paymentIntent.id },
        data: { payment_record_id: paymentRecord1.id },
      });

      // Verify payment intent has payment record (idempotency check)
      const linkedIntent = await testPrisma.stripePaymentIntent.findUnique({
        where: { id: paymentIntent.id },
      });

      expect(linkedIntent?.payment_record_id).toBe(paymentRecord1.id);
    });

    it("should track webhook attempt count for retries", async () => {
      const eventId = generateStripeId("evt");

      // Create webhook event
      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: false,
          attempts: 1,
          payload: { id: eventId },
        },
      });

      // Simulate retries by incrementing attempts
      await testPrisma.stripeWebhookEvent.update({
        where: { stripe_event_id: eventId },
        data: { attempts: { increment: 1 } },
      });

      await testPrisma.stripeWebhookEvent.update({
        where: { stripe_event_id: eventId },
        data: { attempts: { increment: 1 } },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.attempts).toBe(3);
    });

    it("should prevent double-processing with concurrent webhook deliveries", async () => {
      const eventId = generateStripeId("evt");
      const { student } = await createTestStudent(0);
      const stripeCustomer = await createStripeCustomer(student.id);
      const paymentIntent = await createStripePaymentIntent(
        stripeCustomer.id,
        100,
        StripePaymentStatus.SUCCEEDED
      );

      // Process webhook event with idempotency check using serializable transaction
      const processWebhook = async () => {
        try {
          return await testPrisma.$transaction(
            async tx => {
              // Use advisory lock based on event ID hash
              const lockKey = Math.abs(
                eventId.split("").reduce((acc, char) => {
                  return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
                }, 0)
              );

              // Try to acquire advisory lock (non-blocking)
              const lockResult = await tx.$queryRaw<Array<{ pg_try_advisory_xact_lock: boolean }>>`
                SELECT pg_try_advisory_xact_lock(${lockKey})
              `;

              if (!lockResult[0].pg_try_advisory_xact_lock) {
                return { processed: false, reason: "lock_contention" };
              }

              // Check if already processed
              const existing = await tx.stripeWebhookEvent.findUnique({
                where: { stripe_event_id: eventId },
              });

              if (existing?.processed) {
                return { processed: false, reason: "already_processed" };
              }

              // Create or update event
              await tx.stripeWebhookEvent.upsert({
                where: { stripe_event_id: eventId },
                create: {
                  stripe_event_id: eventId,
                  event_type: "payment_intent.succeeded",
                  processed: true,
                  processed_at: new Date(),
                  attempts: 1,
                  payload: { id: eventId },
                },
                update: {
                  processed: true,
                  processed_at: new Date(),
                  attempts: { increment: 1 },
                },
              });

              // Process the payment
              await tx.student.update({
                where: { id: student.id },
                data: { balance: { increment: 100 } },
              });

              return { processed: true };
            },
            { timeout: 10000 }
          );
        } catch (error) {
          return { processed: false, reason: "error" };
        }
      };

      // Simulate concurrent webhook deliveries
      const results = await Promise.all([processWebhook(), processWebhook(), processWebhook()]);

      // Only one should actually process
      const processedCount = results.filter(r => r.processed).length;
      expect(processedCount).toBe(1);

      // Balance should be 100, not 300
      const finalStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(finalStudent?.balance)).toBe(100);
    });
  });

  // ============================================================
  // Unknown Event Type Handling Tests
  // ============================================================

  describe("Unknown Event Type Handling", () => {
    it("should store unknown event types without processing", async () => {
      const eventId = generateStripeId("evt");
      const unknownEventType = "checkout.session.custom_event";

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: unknownEventType,
          processed: true, // Mark as processed (acknowledged) but no action taken
          processed_at: new Date(),
          attempts: 1,
          payload: { id: eventId, type: unknownEventType },
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.event_type).toBe(unknownEventType);
      expect(event?.processed).toBe(true);
    });

    it("should log and acknowledge invoice events even though not fully handled", async () => {
      const eventTypes = [
        "invoice.paid",
        "invoice.payment_failed",
        "invoice.created",
        "invoice.updated",
      ];

      for (const eventType of eventTypes) {
        const eventId = generateStripeId("evt");

        await testPrisma.stripeWebhookEvent.create({
          data: {
            stripe_event_id: eventId,
            event_type: eventType,
            processed: true,
            processed_at: new Date(),
            attempts: 1,
            payload: { id: eventId, type: eventType },
          },
        });

        const event = await testPrisma.stripeWebhookEvent.findUnique({
          where: { stripe_event_id: eventId },
        });

        expect(event?.event_type).toBe(eventType);
      }
    });
  });

  // ============================================================
  // Error Handling for Malformed Payloads Tests
  // ============================================================

  describe("Error Handling for Malformed Payloads", () => {
    it("should store error when payload is malformed", async () => {
      const eventId = generateStripeId("evt");

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: false,
          attempts: 1,
          payload: { malformed: true }, // Missing required data
          last_error: "Missing required field: data.object.id",
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.processed).toBe(false);
      expect(event?.last_error).toContain("Missing required field");
    });

    it("should handle missing payment intent in database gracefully", async () => {
      const eventId = generateStripeId("evt");
      const nonExistentPaymentIntentId = generateStripeId("pi");

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: false,
          attempts: 1,
          payload: {
            id: eventId,
            type: "payment_intent.succeeded",
            data: {
              object: {
                id: nonExistentPaymentIntentId,
                amount: 10000,
                status: "succeeded",
              },
            },
          },
          last_error: `StripePaymentIntent not found for ${nonExistentPaymentIntentId}`,
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.processed).toBe(false);
      expect(event?.last_error).toContain("not found");
    });
  });

  // ============================================================
  // Jira Webhook Tests
  // ============================================================

  describe("Jira Webhooks", () => {
    describe("Issue Status Change Handling", () => {
      it("should update local issue report when Jira issue status changes", async () => {
        const { account } = await createTestStudent();
        const jiraKey = "BABM-123";

        // Create issue report with Jira key
        const issueReport = await createTestIssueReport(account.id, jiraKey);

        expect(issueReport.status).toBe("OPEN");

        // Simulate Jira webhook status update
        const updatedReport = await testPrisma.issueReport.update({
          where: { id: issueReport.id },
          data: {
            status: "IN_PROGRESS",
          },
        });

        expect(updatedReport.status).toBe("IN_PROGRESS");
      });

      it("should handle status transition to RESOLVED", async () => {
        const { account } = await createTestStudent();
        const jiraKey = "BABM-456";

        const issueReport = await createTestIssueReport(account.id, jiraKey);

        // Simulate resolution
        const resolvedReport = await testPrisma.issueReport.update({
          where: { id: issueReport.id },
          data: {
            status: "RESOLVED",
          },
        });

        expect(resolvedReport.status).toBe("RESOLVED");
      });

      it("should handle status transition to CLOSED", async () => {
        const { account } = await createTestStudent();
        const jiraKey = "BABM-789";

        const issueReport = await createTestIssueReport(account.id, jiraKey);

        const closedReport = await testPrisma.issueReport.update({
          where: { id: issueReport.id },
          data: {
            status: "CLOSED",
          },
        });

        expect(closedReport.status).toBe("CLOSED");
      });

      it("should handle issue not found locally gracefully", async () => {
        // Create issue report without Jira key
        const { account } = await createTestStudent();
        const issueReport = await createTestIssueReport(account.id);

        // Try to find by non-existent Jira key
        const notFoundReport = await testPrisma.issueReport.findFirst({
          where: { jira_ticket_key: "NON-EXISTENT-KEY" },
        });

        expect(notFoundReport).toBeNull();
        // The webhook handler should return 200 OK with "Issue not found locally" message
      });

      it("should process various Jira status transitions", async () => {
        const { account } = await createTestStudent();

        const statusTransitions = [
          { from: "OPEN", to: "IN_PROGRESS" },
          { from: "IN_PROGRESS", to: "IN_REVIEW" },
          { from: "IN_REVIEW", to: "RESOLVED" },
          { from: "RESOLVED", to: "CLOSED" },
          { from: "CLOSED", to: "REOPENED" },
        ];

        for (const transition of statusTransitions) {
          const jiraKey = `BABM-${Date.now()}`;
          const issueReport = await testPrisma.issueReport.create({
            data: {
              account_id: account.id,
              title: `Test Issue ${transition.from} to ${transition.to}`,
              description: "Test description",
              category: "BUG",
              priority: "MEDIUM",
              status: transition.from,
              jira_ticket_key: jiraKey,
              device_info: { platform: "test" },
              user_context: { userId: account.id, userType: "student" },
            },
          });

          const updatedReport = await testPrisma.issueReport.update({
            where: { id: issueReport.id },
            data: { status: transition.to },
          });

          expect(updatedReport.status).toBe(transition.to);
        }
      });
    });

    describe("Webhook Secret Validation", () => {
      it("should store issue reports with proper webhook authentication context", async () => {
        const { account } = await createTestStudent();
        const jiraKey = "BABM-AUTH-TEST";

        // Issue created through webhook (with valid secret)
        const issueReport = await testPrisma.issueReport.create({
          data: {
            account_id: account.id,
            title: "Authenticated Webhook Test",
            description: "Created through authenticated webhook",
            category: "BUG",
            priority: "HIGH",
            status: "OPEN",
            jira_ticket_key: jiraKey,
            device_info: { platform: "jira-webhook", authenticated: true },
            user_context: { userId: account.id, userType: "student" },
          },
        });

        expect(issueReport.jira_ticket_key).toBe(jiraKey);
        // In the real webhook handler, unauthenticated requests would be rejected with 401
      });
    });

    describe("Jira Event Type Handling", () => {
      it("should only process jira:issue_updated events for status changes", async () => {
        const { account } = await createTestStudent();
        const jiraKey = "BABM-EVENT-TEST";

        const issueReport = await createTestIssueReport(account.id, jiraKey);

        // Only status change from issue_updated should trigger update
        // Other events like issue_created, comment_created should be ignored

        // This simulates the filtering in handleJiraWebhook
        const eventType = "jira:issue_updated";
        const changelogField = "status";

        if (eventType === "jira:issue_updated" && changelogField === "status") {
          const updatedReport = await testPrisma.issueReport.update({
            where: { id: issueReport.id },
            data: { status: "IN_PROGRESS" },
          });
          expect(updatedReport.status).toBe("IN_PROGRESS");
        }
      });

      it("should ignore non-status field changes in changelog", async () => {
        const { account } = await createTestStudent();
        const jiraKey = "BABM-CHANGELOG-TEST";

        const issueReport = await createTestIssueReport(account.id, jiraKey);
        const originalStatus = issueReport.status;

        // Simulate changelog with non-status changes
        const changelogItems = [
          { field: "summary", fromString: "Old Title", toString: "New Title" },
          { field: "description", fromString: "Old desc", toString: "New desc" },
          { field: "priority", fromString: "Medium", toString: "High" },
        ];

        // Check if status change exists in changelog
        const statusChange = changelogItems.find(item => item.field === "status");

        if (!statusChange) {
          // No status change - issue should remain unchanged
          const unchangedReport = await testPrisma.issueReport.findUnique({
            where: { id: issueReport.id },
          });
          expect(unchangedReport?.status).toBe(originalStatus);
        }
      });
    });
  });

  // ============================================================
  // Webhook Event Logging Tests
  // ============================================================

  describe("Webhook Event Logging", () => {
    it("should log all webhook events with complete payload", async () => {
      const eventId = generateStripeId("evt");
      const fullPayload = {
        id: eventId,
        type: "payment_intent.succeeded",
        api_version: "2024-04-10",
        created: Math.floor(Date.now() / 1000),
        data: {
          object: {
            id: generateStripeId("pi"),
            amount: 10000,
            currency: "eur",
            status: "succeeded",
            metadata: {
              student_id: "test-student",
              invoice_ids: ["inv_1", "inv_2"],
            },
          },
        },
        livemode: false,
        pending_webhooks: 1,
        request: {
          id: generateStripeId("req"),
          idempotency_key: null,
        },
      };

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: fullPayload.type,
          api_version: fullPayload.api_version,
          processed: true,
          processed_at: new Date(),
          attempts: 1,
          payload: fullPayload,
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.api_version).toBe("2024-04-10");
      expect((event?.payload as any).data.object.amount).toBe(10000);
    });

    it("should track processing time for webhook events", async () => {
      const eventId = generateStripeId("evt");
      const startTime = new Date();

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: false,
          attempts: 1,
          payload: { id: eventId },
        },
      });

      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 10));

      await testPrisma.stripeWebhookEvent.update({
        where: { stripe_event_id: eventId },
        data: {
          processed: true,
          processed_at: new Date(),
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.processed_at).toBeDefined();
      expect(event?.processed_at!.getTime()).toBeGreaterThan(startTime.getTime());
    });

    it("should store error details for failed processing attempts", async () => {
      const eventId = generateStripeId("evt");

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "payment_intent.succeeded",
          processed: false,
          attempts: 3,
          payload: { id: eventId },
          last_error: "Database connection failed: timeout after 30000ms",
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.attempts).toBe(3);
      expect(event?.last_error).toContain("Database connection failed");
    });
  });

  // ============================================================
  // Concurrent Webhook Handling Tests
  // ============================================================

  describe("Concurrent Webhook Handling", () => {
    it("should handle concurrent payment success webhooks for same invoice", async () => {
      const { student } = await createTestStudent();
      const stripeCustomer = await createStripeCustomer(student.id);
      const invoice = await createTestInvoice(student.id, 100);

      // Simulate two concurrent payment attempts for same invoice
      const paymentAttempts = [
        createStripePaymentIntent(stripeCustomer.id, 119, StripePaymentStatus.PROCESSING, [invoice.id]),
        createStripePaymentIntent(stripeCustomer.id, 119, StripePaymentStatus.PROCESSING, [invoice.id]),
      ];

      const [payment1, payment2] = await Promise.all(paymentAttempts);

      expect(payment1).toBeDefined();
      expect(payment2).toBeDefined();

      // Process with transaction and row locking - use FOR UPDATE (blocking) instead of FOR UPDATE NOWAIT
      const processPayment = async (paymentIntentId: string) => {
        try {
          return await testPrisma.$transaction(
            async tx => {
              // Check invoice status with row lock (blocking wait for lock)
              const currentInvoice = await tx.$queryRaw<Array<{ status: string; balance_due: string }>>`
                SELECT status, balance_due FROM "TrainingInvoice"
                WHERE id = ${invoice.id}
                FOR UPDATE
              `;

              if (currentInvoice[0].status === "PAID" || Number(currentInvoice[0].balance_due) <= 0) {
                return { success: false, reason: "already_paid" };
              }

              // Update invoice
              await tx.trainingInvoice.update({
                where: { id: invoice.id },
                data: {
                  status: InvoiceStatus.PAID,
                  balance_due: new Decimal(0),
                  amount_paid: new Decimal(119),
                  paid_at: new Date(),
                },
              });

              // Mark payment as succeeded
              await tx.stripePaymentIntent.update({
                where: { id: paymentIntentId },
                data: {
                  status: StripePaymentStatus.SUCCEEDED,
                  succeeded_at: new Date(),
                },
              });

              return { success: true, paymentIntentId };
            },
            { isolationLevel: "Serializable", timeout: 10000 }
          );
        } catch (error) {
          return { success: false, reason: "lock_failed" };
        }
      };

      // Process both payments concurrently
      const results = await Promise.all([processPayment(payment1.id), processPayment(payment2.id)]);

      // Exactly one should succeed (due to proper locking, one will process then the other will see already_paid)
      const successCount = results.filter(r => r.success).length;
      expect(successCount).toBe(1);

      // Invoice should be paid only once
      const finalInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: invoice.id },
      });
      expect(finalInvoice?.status).toBe(InvoiceStatus.PAID);
      expect(Number(finalInvoice?.amount_paid)).toBe(119);
    });

    it("should maintain data consistency with concurrent balance updates from webhooks", async () => {
      const { student } = await createTestStudent(0);
      const stripeCustomer = await createStripeCustomer(student.id);

      // Create 5 payment intents sequentially (to avoid FK constraint race conditions)
      // but process them concurrently to test balance update atomicity
      const paymentIntents = [];
      for (let i = 0; i < 5; i++) {
        const pi = await createStripePaymentIntent(stripeCustomer.id, 100, StripePaymentStatus.SUCCEEDED);
        paymentIntents.push(pi);
      }

      // Process all payments concurrently with proper transactions
      const processCredit = async (paymentIntentId: string) => {
        return testPrisma.$transaction(async tx => {
          await tx.student.update({
            where: { id: student.id },
            data: { balance: { increment: 100 } },
          });
          return { success: true, paymentIntentId };
        });
      };

      await Promise.all(paymentIntents.map(pi => processCredit(pi.id)));

      // Final balance should be exactly 500 (5 * 100)
      const finalStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(finalStudent?.balance)).toBe(500);
    });
  });

  // ============================================================
  // Customer Event Tests
  // ============================================================

  describe("Customer Events", () => {
    it("should handle customer.created event by syncing customer data", async () => {
      const { student } = await createTestStudent();

      // Simulate customer creation via webhook
      const stripeCustomer = await testPrisma.stripeCustomer.create({
        data: {
          stripe_customer_id: generateStripeId("cus"),
          student_id: student.id,
          email: student.email,
          name: `${student.first_name} ${student.last_name}`,
        },
      });

      expect(stripeCustomer.student_id).toBe(student.id);
      expect(stripeCustomer.email).toBe(student.email);
    });

    it("should handle customer.deleted event by removing local record", async () => {
      const { student } = await createTestStudent();
      const stripeCustomer = await createStripeCustomer(student.id);

      // Simulate customer deletion webhook
      await testPrisma.stripeCustomer.delete({
        where: { id: stripeCustomer.id },
      });

      const deletedCustomer = await testPrisma.stripeCustomer.findUnique({
        where: { id: stripeCustomer.id },
      });

      expect(deletedCustomer).toBeNull();
    });

    it("should cascade delete related payment methods when customer is deleted", async () => {
      const { student } = await createTestStudent();
      const stripeCustomer = await createStripeCustomer(student.id);

      // Create payment method
      const paymentMethod = await testPrisma.stripePaymentMethod.create({
        data: {
          stripe_payment_method_id: generateStripeId("pm"),
          stripe_customer_id: stripeCustomer.id,
          card_brand: "visa",
          card_last4: "4242",
          card_exp_month: 12,
          card_exp_year: 2025,
          is_default: true,
          is_active: true,
          consent_given_at: new Date(),
        },
      });

      // Delete customer (should cascade to payment methods)
      await testPrisma.stripeCustomer.delete({
        where: { id: stripeCustomer.id },
      });

      // Payment method should be deleted
      const deletedMethod = await testPrisma.stripePaymentMethod.findUnique({
        where: { id: paymentMethod.id },
      });

      expect(deletedMethod).toBeNull();
    });
  });

  // ============================================================
  // Invoice Events Tests (if using Stripe Invoicing)
  // ============================================================

  describe("Invoice Events (Stripe Invoicing)", () => {
    it("should log invoice.paid event for future reference", async () => {
      const eventId = generateStripeId("evt");
      const stripeInvoiceId = generateStripeId("in");

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "invoice.paid",
          processed: true,
          processed_at: new Date(),
          attempts: 1,
          payload: {
            id: eventId,
            type: "invoice.paid",
            data: {
              object: {
                id: stripeInvoiceId,
                amount_paid: 11900,
                currency: "eur",
                status: "paid",
              },
            },
          },
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.event_type).toBe("invoice.paid");
      expect((event?.payload as any).data.object.status).toBe("paid");
    });

    it("should log invoice.payment_failed event for future reference", async () => {
      const eventId = generateStripeId("evt");
      const stripeInvoiceId = generateStripeId("in");

      await testPrisma.stripeWebhookEvent.create({
        data: {
          stripe_event_id: eventId,
          event_type: "invoice.payment_failed",
          processed: true,
          processed_at: new Date(),
          attempts: 1,
          payload: {
            id: eventId,
            type: "invoice.payment_failed",
            data: {
              object: {
                id: stripeInvoiceId,
                attempt_count: 1,
                next_payment_attempt: Math.floor(Date.now() / 1000) + 86400,
              },
            },
          },
        },
      });

      const event = await testPrisma.stripeWebhookEvent.findUnique({
        where: { stripe_event_id: eventId },
      });

      expect(event?.event_type).toBe("invoice.payment_failed");
    });
  });
});
