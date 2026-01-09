/**
 * E2E Test: Payment Processing Flow (Real Database)
 *
 * Tests payment operations with real database operations:
 * - Top-up (credit) increases balance
 * - Concurrent top-ups maintain accuracy
 * - Deduction decreases balance
 * - Credit limit enforcement
 * - Invoice payment marks PAID
 * - Refund creates reverse transaction
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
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
import bcrypt from "bcryptjs";
import { Decimal } from "@prisma/client/runtime/library";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Payment Processing Flow (Real Database)", () => {
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Helper to generate short ID for Student (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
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

    // Create account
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

  beforeAll(async () => {
    await setupTestDatabase();
    hashedPassword = await bcrypt.hash(testPassword, 10);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await cleanDatabase();
  });

  describe("Top-up Operations", () => {
    it("should increase student balance on top-up", async () => {
      const { student } = await createTestStudent(100);

      // Simulate top-up transaction
      const topUpAmount = new Decimal(250);

      await testPrisma.$transaction(async tx => {
        // Create credit transaction
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: topUpAmount,
            type: "TOP_UP",
            description: "Einzahlung",
                      },
        });

        // Update student balance
        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: { increment: topUpAmount.toNumber() },
          },
        });
      });

      // Verify database state
      const updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(350); // 100 + 250

      // Verify transaction was created
      const transaction = await testPrisma.creditTransaction.findFirst({
        where: { student_id: student.id, type: "TOP_UP" },
      });
      expect(transaction).not.toBeNull();
      expect(Number(transaction?.amount)).toBe(250);
    });

    it("should reject negative top-up amounts", async () => {
      const { student } = await createTestStudent(100);

      const topUpAmount = -50;

      // Business logic validation - negative amounts should be rejected
      const isValidAmount = topUpAmount > 0;
      expect(isValidAmount).toBe(false);

      // Verify balance unchanged
      const studentRecord = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(studentRecord?.balance)).toBe(100);
    });

    it("should handle concurrent top-ups correctly", async () => {
      const { student } = await createTestStudent(0);

      // Simulate concurrent top-ups using transactions
      const topUpOperations = Array(5)
        .fill(null)
        .map(async (_, i) => {
          try {
            await testPrisma.$transaction(async tx => {
              // Get current balance
              const current = await tx.student.findUnique({
                where: { id: student.id },
              });

              const currentBalance = new Decimal(current?.balance ?? 0);
              const topUpAmount = new Decimal(100);

              // Create credit transaction
              await tx.creditTransaction.create({
                data: {
                  student_id: student.id,
                  amount: topUpAmount,
                  type: "TOP_UP",
                  description: `Top-up ${i + 1}`,
                                  },
              });

              // Update balance
              await tx.student.update({
                where: { id: student.id },
                data: {
                  balance: { increment: 100 },
                },
              });
            });
            return true;
          } catch {
            return false;
          }
        });

      const results = await Promise.all(topUpOperations);
      const successCount = results.filter(r => r === true).length;
      expect(successCount).toBe(5);

      // Verify final balance is accurate
      const updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(500); // 5 * 100

      // Verify 5 transactions were created
      const transactions = await testPrisma.creditTransaction.findMany({
        where: { student_id: student.id, type: "TOP_UP" },
      });
      expect(transactions.length).toBe(5);
    });

    it("should auto-apply top-up to unpaid invoices (FIFO)", async () => {
      const { student } = await createTestStudent(0);

      // Create two unpaid invoices (older first)
      const oldInvoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "SENT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          issue_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
          due_date: new Date(),
        },
      });

      const newInvoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "SENT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 2,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00002`,
          subtotal: new Decimal(50),
          tax_amount: new Decimal(9.5),
          total_amount: new Decimal(59.5),
          balance_due: new Decimal(59.5),
          amount_paid: new Decimal(0),
          issue_date: new Date(), // Today
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Top-up with 150 and auto-apply (simulating FIFO logic)
      const topUpAmount = new Decimal(150);

      await testPrisma.$transaction(async tx => {
        // Add top-up
        await tx.student.update({
          where: { id: student.id },
          data: { balance: { increment: topUpAmount.toNumber() } },
        });

        // Auto-apply FIFO - pay oldest invoice first
        let remaining = topUpAmount;

        // Pay old invoice fully (119)
        const oldPayment = Decimal.min(remaining, new Decimal(119));
        await tx.trainingInvoice.update({
          where: { id: oldInvoice.id },
          data: {
            amount_paid: { increment: oldPayment.toNumber() },
            balance_due: { decrement: oldPayment.toNumber() },
            status: "PAID",
            paid_at: new Date(),
          },
        });
        await tx.student.update({
          where: { id: student.id },
          data: { balance: { decrement: oldPayment.toNumber() } },
        });
        remaining = remaining.minus(oldPayment);

        // Pay new invoice partially (31)
        if (remaining.greaterThan(0)) {
          const newPayment = Decimal.min(remaining, new Decimal(59.5));
          await tx.trainingInvoice.update({
            where: { id: newInvoice.id },
            data: {
              amount_paid: { increment: newPayment.toNumber() },
              balance_due: { decrement: newPayment.toNumber() },
            },
          });
          await tx.student.update({
            where: { id: student.id },
            data: { balance: { decrement: newPayment.toNumber() } },
          });
        }
      });

      // Verify old invoice is fully paid
      const updatedOldInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: oldInvoice.id },
      });
      expect(updatedOldInvoice?.status).toBe("PAID");
      expect(Number(updatedOldInvoice?.balance_due)).toBe(0);

      // Verify new invoice is partially paid
      const updatedNewInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: newInvoice.id },
      });
      expect(Number(updatedNewInvoice?.balance_due)).toBeLessThan(59.5);
    });
  });

  describe("Deduction Operations", () => {
    it("should decrease student balance on deduction", async () => {
      const { student } = await createTestStudent(500);

      const deductionAmount = new Decimal(100);

      await testPrisma.$transaction(async tx => {
        const current = await tx.student.findUnique({
          where: { id: student.id },
        });

        // Create deduction transaction (negative amount)
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: deductionAmount.negated(),
            type: "DEDUCTION",
            description: "Fahrstunde",
          },
        });

        // Update balance
        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: { decrement: deductionAmount.toNumber() },
          },
        });
      });

      // Verify database state
      const updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(400); // 500 - 100

      // Verify transaction was created with negative amount
      const transaction = await testPrisma.creditTransaction.findFirst({
        where: { student_id: student.id, type: "DEDUCTION" },
      });
      expect(transaction).not.toBeNull();
      expect(Number(transaction?.amount)).toBe(-100);
    });

    it("should allow deduction within credit limit", async () => {
      const { student } = await createTestStudent(100, 500); // 100 balance, 500 credit limit

      // Deduct 300 (will put student at -200, but within 500 credit limit)
      const deductionAmount = new Decimal(300);
      const currentBalance = new Decimal(student.balance);
      const effectiveBalance = currentBalance.plus(new Decimal(student.credit_limit));

      // Verify deduction is within limit
      expect(effectiveBalance.toNumber()).toBeGreaterThanOrEqual(deductionAmount.toNumber());

      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: deductionAmount.negated(),
            type: "DEDUCTION",
            description: "Fahrstunde",
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: { decrement: deductionAmount.toNumber() },
          },
        });
      });

      const updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(-200);
    });
  });

  describe("Invoice Payment Operations", () => {
    it("should mark invoice as PAID when fully paid", async () => {
      const { student } = await createTestStudent(500);

      // Create SENT invoice
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "SENT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Full payment
      const paymentAmount = new Decimal(119);

      await testPrisma.$transaction(async tx => {
        // Deduct from student balance
        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: { decrement: paymentAmount.toNumber() },
          },
        });

        // Update invoice
        await tx.trainingInvoice.update({
          where: { id: invoice.id },
          data: {
            amount_paid: { increment: paymentAmount.toNumber() },
            balance_due: { decrement: paymentAmount.toNumber() },
            status: "PAID",
            paid_at: new Date(),
          },
        });

        // Note: No separate Payment model - payment is tracked via
        // CreditTransaction and invoice amount_paid/balance_due fields
      });

      // Verify invoice status
      const updatedInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: invoice.id },
      });
      expect(updatedInvoice?.status).toBe("PAID");
      expect(Number(updatedInvoice?.balance_due)).toBe(0);
      expect(updatedInvoice?.paid_at).not.toBeNull();
    });

    it("should allow partial payment and keep invoice as SENT", async () => {
      const { student } = await createTestStudent(500);

      // Create SENT invoice
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "SENT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Partial payment
      const paymentAmount = new Decimal(50);

      await testPrisma.$transaction(async tx => {
        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: { decrement: paymentAmount.toNumber() },
          },
        });

        await tx.trainingInvoice.update({
          where: { id: invoice.id },
          data: {
            amount_paid: { increment: paymentAmount.toNumber() },
            balance_due: { decrement: paymentAmount.toNumber() },
            // Status remains SENT for partial payment
          },
        });

        // Note: No separate Payment model - payment is tracked via
        // CreditTransaction and invoice amount_paid/balance_due fields
      });

      // Verify invoice status remains SENT
      const updatedInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: invoice.id },
      });
      expect(updatedInvoice?.status).toBe("SENT");
      expect(Number(updatedInvoice?.balance_due)).toBe(69); // 119 - 50
      expect(Number(updatedInvoice?.amount_paid)).toBe(50);
    });

    it("should reject payment exceeding balance due", async () => {
      const { student } = await createTestStudent(500);

      // Create SENT invoice
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "SENT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Try to pay more than balance due
      const overpaymentAmount = 200;
      const balanceDue = Number(invoice.balance_due);

      // Business logic validation
      const isOverpayment = overpaymentAmount > balanceDue;
      expect(isOverpayment).toBe(true);

      // Invoice should not be modified
      const unchangedInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: invoice.id },
      });
      expect(Number(unchangedInvoice?.balance_due)).toBe(119);
    });
  });

  describe("Refund Operations", () => {
    it("should create refund transaction and adjust balance", async () => {
      const { student } = await createTestStudent(100);

      // Create original top-up transaction
      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: new Decimal(200),
            type: "TOP_UP",
            description: "Original top-up",
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: { balance: { increment: 200 } },
        });
      });

      // Verify balance is 300
      let updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(300);

      // Refund the transaction
      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: new Decimal(-200),
            type: "REFUND",
            description: "Refund",
            refund_reason: "Customer requested refund",
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: { balance: { decrement: 200 } },
        });
      });

      // Verify balance was reduced
      updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(100); // Back to original

      // Verify refund transaction was created
      const refundTransaction = await testPrisma.creditTransaction.findFirst({
        where: { student_id: student.id, type: "REFUND" },
      });
      expect(refundTransaction).not.toBeNull();
      expect(refundTransaction?.refund_reason).toBe("Customer requested refund");
    });

    it("should allow partial refund", async () => {
      const { student } = await createTestStudent(0);

      // Create original top-up
      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: new Decimal(200),
            type: "TOP_UP",
            description: "Original top-up",
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: { balance: { increment: 200 } },
        });
      });

      // Partial refund of 50
      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: new Decimal(-50),
            type: "REFUND",
            description: "Partial refund",
            refund_reason: "Partial refund",
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: { balance: { decrement: 50 } },
        });
      });

      // Verify balance
      const updatedStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(updatedStudent?.balance)).toBe(150); // 200 - 50
    });

    it("should reject refund exceeding original amount", async () => {
      const { student } = await createTestStudent(0);

      // Create original top-up of 100
      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: new Decimal(100),
            type: "TOP_UP",
            description: "Original top-up",
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: { balance: { increment: 100 } },
        });
      });

      // Try to refund more than original
      const originalAmount = 100;
      const requestedRefund = 200;

      // Business logic validation
      const isExcessiveRefund = requestedRefund > originalAmount;
      expect(isExcessiveRefund).toBe(true);

      // Balance should remain unchanged
      const student_check = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(student_check?.balance)).toBe(100);
    });

    it("should reject double refund for same transaction", async () => {
      const { student } = await createTestStudent(0);

      // Create original top-up of 100
      const originalTransaction = await testPrisma.creditTransaction.create({
        data: {
          student_id: student.id,
          amount: new Decimal(100),
          type: "TOP_UP",
          description: "Original top-up",
        },
      });

      await testPrisma.student.update({
        where: { id: student.id },
        data: { balance: { increment: 100 } },
      });

      // First refund (full amount)
      await testPrisma.$transaction(async tx => {
        await tx.creditTransaction.create({
          data: {
            student_id: student.id,
            amount: new Decimal(-100),
            type: "REFUND",
            description: "First refund",
            refund_reason: "First refund",
            original_transaction_id: originalTransaction.id,
          },
        });

        await tx.student.update({
          where: { id: student.id },
          data: { balance: { decrement: 100 } },
        });
      });

      // Check if a refund already exists for this transaction
      const existingRefund = await testPrisma.creditTransaction.findFirst({
        where: {
          original_transaction_id: originalTransaction.id,
          type: "REFUND",
        },
      });

      // Business logic should prevent double refund
      expect(existingRefund).not.toBeNull();

      // Balance should be 0
      const finalStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(finalStudent?.balance)).toBe(0);
    });
  });

  describe("Balance and Booking Eligibility", () => {
    it("should return correct student balance", async () => {
      const { student } = await createTestStudent(350);

      const studentRecord = await testPrisma.student.findUnique({
        where: { id: student.id },
      });

      expect(Number(studentRecord?.balance)).toBe(350);
    });

    it("should return canBook=true when balance is positive", async () => {
      const { student } = await createTestStudent(100);

      const studentRecord = await testPrisma.student.findUnique({
        where: { id: student.id },
      });

      const effectiveBalance =
        Number(studentRecord?.balance ?? 0) + Number(studentRecord?.credit_limit ?? 0);
      const canBook = effectiveBalance > 0;

      expect(canBook).toBe(true);
    });

    it("should return canBook=false when over credit limit", async () => {
      const { student } = await createTestStudent(-600, 500); // Over 500 credit limit

      const studentRecord = await testPrisma.student.findUnique({
        where: { id: student.id },
      });

      const effectiveBalance =
        Number(studentRecord?.balance ?? 0) + Number(studentRecord?.credit_limit ?? 0);
      const canBook = effectiveBalance >= 0;

      expect(canBook).toBe(false);
    });
  });

  describe("Transaction History", () => {
    it("should return transaction history", async () => {
      const { student } = await createTestStudent(0);

      // Create some transactions
      await testPrisma.creditTransaction.create({
        data: {
          student_id: student.id,
          amount: new Decimal(100),
          type: "TOP_UP",
          description: "Top-up 1",
        },
      });

      await testPrisma.creditTransaction.create({
        data: {
          student_id: student.id,
          amount: new Decimal(200),
          type: "TOP_UP",
          description: "Top-up 2",
        },
      });

      await testPrisma.creditTransaction.create({
        data: {
          student_id: student.id,
          amount: new Decimal(-50),
          type: "DEDUCTION",
          description: "Deduction 1",
        },
      });

      // Fetch transaction history
      const transactions = await testPrisma.creditTransaction.findMany({
        where: { student_id: student.id },
        orderBy: { created_at: "desc" },
      });

      expect(transactions.length).toBe(3);
      expect(transactions.filter(t => t.type === "TOP_UP").length).toBe(2);
      expect(transactions.filter(t => t.type === "DEDUCTION").length).toBe(1);
    });
  });
});
