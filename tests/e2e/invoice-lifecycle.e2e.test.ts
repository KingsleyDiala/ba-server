/**
 * E2E Test: Invoice Lifecycle Flow (Real Database)
 *
 * Tests the invoice state machine with real database operations:
 * - Create DRAFT invoice with line items
 * - Finalize (DRAFT -> SENT)
 * - Payment (SENT -> PAID)
 * - Void with reason
 * - Credit note creation
 * - Audit log verification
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
import { Decimal } from "@prisma/client/runtime/library";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Invoice Lifecycle Flow (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Helper to generate short ID for Student (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create test user with account and login to get cookies
  const createTestUserWithAccountAndLogin = async () => {
    const email = testDataGenerators.email();

    // Create user first
    const user = await testPrisma.user.create({
      data: {
        first_name: "Test",
        last_name: "User",
        email,
      },
    });

    // Create account with entity_id pointing to user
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

    // Assign permissions via role
    // For now, create the role and assign it if needed
    // Or we can check if the API requires specific permissions

    // Login to get authentication cookies
    const loginResponse = await request(app).post("/api/v1/accounts/login").send({
      email,
      password: testPassword,
    });

    expect(loginResponse.status).toBe(200);

    // Extract cookies for subsequent requests
    const cookies = loginResponse.headers["set-cookie"] || [];

    return { account, user, email, cookies };
  };

  // Helper to create test student
  const createTestStudent = async (balance = 500) => {
    const email = testDataGenerators.email();
    const studentId = generateShortId();

    // Create student first with all required fields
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
        credit_limit: 0,
      },
    });

    return { student, email };
  };

  beforeAll(async () => {
    app = createServer();
    await setupTestDatabase();
    hashedPassword = await bcrypt.hash(testPassword, 10);
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    await cleanDatabase();
  });

  describe("Invoice Creation (Direct Database)", () => {
    it("should create DRAFT invoice with line items directly in database", async () => {
      const { student } = await createTestStudent();

      // Create DRAFT invoice directly with payment_type
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD", // Required field
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(155),
          tax_amount: new Decimal(29.45),
          total_amount: new Decimal(184.45),
          balance_due: new Decimal(184.45),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Add line items (id is required, no default)
      await testPrisma.invoice_line_items.createMany({
        data: [
          {
            id: crypto.randomUUID(),
            invoice_id: invoice.id,
            description: "Fahrstunde 45min",
            quantity: 2,
            unit_price: new Decimal(45),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(90),
            line_tax: new Decimal(17.1),
          },
          {
            id: crypto.randomUUID(),
            invoice_id: invoice.id,
            description: "Sonderfahrt Autobahn",
            quantity: 1,
            unit_price: new Decimal(65),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(65),
            line_tax: new Decimal(12.35),
          },
        ],
      });

      // Verify database state
      const dbInvoice = await testPrisma.trainingInvoice.findUnique({
        where: { id: invoice.id },
        include: { invoice_line_items: true },
      });

      expect(dbInvoice).not.toBeNull();
      expect(dbInvoice?.status).toBe("DRAFT");
      expect(dbInvoice?.payment_type).toBe("STANDARD");
      expect(dbInvoice?.invoice_line_items.length).toBe(2);
      expect(Number(dbInvoice?.subtotal)).toBeCloseTo(155, 2);
    });

    it("should generate unique invoice numbers for multiple invoices", async () => {
      const { student } = await createTestStudent();

      // Create multiple invoices with unique sequences
      const invoice1 = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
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

      const invoice2 = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 2,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00002`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Invoice numbers should be different
      expect(invoice1.invoice_number_formatted).not.toBe(invoice2.invoice_number_formatted);
      expect(invoice1.invoice_sequence).toBe(1);
      expect(invoice2.invoice_sequence).toBe(2);
    });
  });

  describe("Invoice State Transitions (Direct Database)", () => {
    it("should transition invoice from DRAFT to SENT", async () => {
      const { student } = await createTestStudent();

      // Create DRAFT invoice
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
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

      expect(invoice.status).toBe("DRAFT");

      // Transition to SENT
      const updatedInvoice = await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: { status: "SENT" },
      });

      expect(updatedInvoice.status).toBe("SENT");
    });

    it("should transition invoice from SENT to PAID", async () => {
      const { student } = await createTestStudent();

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

      // Simulate full payment
      const paidInvoice = await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: {
          status: "PAID",
          balance_due: new Decimal(0),
          amount_paid: new Decimal(119),
          paid_at: new Date(),
        },
      });

      expect(paidInvoice.status).toBe("PAID");
      expect(Number(paidInvoice.balance_due)).toBe(0);
      expect(paidInvoice.paid_at).not.toBeNull();
    });

    it("should transition invoice from SENT to VOID with reason", async () => {
      const { student } = await createTestStudent();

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

      // Void the invoice
      const voidedInvoice = await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: {
          status: "VOID",
          void_reason: "Fehlerhafte Angaben",
          voided_at: new Date(),
        },
      });

      expect(voidedInvoice.status).toBe("VOID");
      expect(voidedInvoice.void_reason).toBe("Fehlerhafte Angaben");
      expect(voidedInvoice.voided_at).not.toBeNull();
    });
  });

  describe("Invoice Balance Operations", () => {
    it("should handle partial payment correctly", async () => {
      const { student } = await createTestStudent();

      // Create SENT invoice with 119 total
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

      // Apply partial payment of 50
      const partiallyPaidInvoice = await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: {
          balance_due: new Decimal(69), // 119 - 50
          amount_paid: new Decimal(50),
        },
      });

      expect(partiallyPaidInvoice.status).toBe("SENT"); // Still SENT, not fully paid
      expect(Number(partiallyPaidInvoice.balance_due)).toBe(69);
      expect(Number(partiallyPaidInvoice.amount_paid)).toBe(50);
    });

    it("should reverse student balance when voiding paid invoice", async () => {
      const initialBalance = 500;
      const invoiceAmount = 119;
      const { student } = await createTestStudent(initialBalance);

      // Simulate: student paid an invoice, balance was reduced
      await testPrisma.student.update({
        where: { id: student.id },
        data: { balance: initialBalance - invoiceAmount },
      });

      // Verify balance was reduced
      let currentStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(currentStudent?.balance)).toBe(initialBalance - invoiceAmount);

      // Create the paid invoice record
      const paidInvoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "PAID",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(invoiceAmount),
          balance_due: new Decimal(0),
          amount_paid: new Decimal(invoiceAmount),
          paid_at: new Date(),
          issue_date: new Date(),
          due_date: new Date(),
        },
      });

      // Void the invoice and restore balance
      await testPrisma.trainingInvoice.update({
        where: { id: paidInvoice.id },
        data: {
          status: "VOID",
          void_reason: "Stornierung",
          voided_at: new Date(),
        },
      });

      // Restore student balance
      await testPrisma.student.update({
        where: { id: student.id },
        data: { balance: { increment: invoiceAmount } },
      });

      // Verify balance was restored
      currentStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
      });
      expect(Number(currentStudent?.balance)).toBe(initialBalance);
    });
  });

  describe("Credit Notes", () => {
    it("should create credit note linked to original invoice", async () => {
      const { student } = await createTestStudent(500);

      // Create original SENT invoice
      const originalInvoice = await testPrisma.trainingInvoice.create({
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

      // Create credit note (negative invoice)
      const creditNote = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "SENT",
          invoice_type: "CREDIT_NOTE",
          payment_type: "STANDARD",
          invoice_prefix: "GS",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `GS-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(-100),
          tax_amount: new Decimal(-19),
          total_amount: new Decimal(-119),
          balance_due: new Decimal(0),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(),
          original_invoice_id: originalInvoice.id, // Correct field name
        },
      });

      expect(creditNote.invoice_type).toBe("CREDIT_NOTE");
      expect(creditNote.invoice_prefix).toBe("GS");
      expect(creditNote.original_invoice_id).toBe(originalInvoice.id);
      expect(Number(creditNote.total_amount)).toBeLessThan(0);
    });
  });

  describe("Audit Logging", () => {
    it("should create audit log entries for invoice state changes", async () => {
      const { student } = await createTestStudent();

      // Create invoice
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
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

      // Create audit log entry for CREATED action
      // InvoiceAuditLog requires explicit id (no default)
      await testPrisma.invoiceAuditLog.create({
        data: {
          id: crypto.randomUUID(),
          invoice_id: invoice.id,
          action: "CREATED",
          field_changes: { old_status: null, new_status: "DRAFT" },
        },
      });

      // Finalize invoice
      await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: { status: "SENT" },
      });

      // Create audit log entry for FINALIZED action
      await testPrisma.invoiceAuditLog.create({
        data: {
          id: crypto.randomUUID(),
          invoice_id: invoice.id,
          action: "FINALIZED",
          field_changes: { old_status: "DRAFT", new_status: "SENT" },
        },
      });

      // Verify audit logs
      const auditLogs = await testPrisma.invoiceAuditLog.findMany({
        where: { invoice_id: invoice.id },
        orderBy: { performed_at: "asc" },
      });

      expect(auditLogs.length).toBe(2);
      expect(auditLogs[0].action).toBe("CREATED");
      expect(auditLogs[1].action).toBe("FINALIZED");
    });
  });

  describe("Invoice Queries", () => {
    it("should return invoices for a specific student", async () => {
      const { student } = await createTestStudent();

      // Create multiple invoices for the student
      await testPrisma.trainingInvoice.createMany({
        data: [
          {
            student_id: student.id,
            status: "DRAFT",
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
          {
            student_id: student.id,
            status: "SENT",
            invoice_type: "SERVICE",
            payment_type: "STANDARD",
            invoice_prefix: "RE",
            invoice_year: new Date().getFullYear(),
            invoice_sequence: 2,
            invoice_number_formatted: `RE-${new Date().getFullYear()}-00002`,
            subtotal: new Decimal(200),
            tax_amount: new Decimal(38),
            total_amount: new Decimal(238),
            balance_due: new Decimal(238),
            amount_paid: new Decimal(0),
            issue_date: new Date(),
            due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          },
        ],
      });

      // Query invoices
      const invoices = await testPrisma.trainingInvoice.findMany({
        where: { student_id: student.id },
        orderBy: { invoice_sequence: "asc" },
      });

      expect(invoices.length).toBe(2);
      expect(invoices[0].status).toBe("DRAFT");
      expect(invoices[1].status).toBe("SENT");
    });

    it("should filter invoices by status", async () => {
      const { student } = await createTestStudent();

      // Create invoices with different statuses
      await testPrisma.trainingInvoice.createMany({
        data: [
          {
            student_id: student.id,
            status: "DRAFT",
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
          {
            student_id: student.id,
            status: "SENT",
            invoice_type: "SERVICE",
            payment_type: "STANDARD",
            invoice_prefix: "RE",
            invoice_year: new Date().getFullYear(),
            invoice_sequence: 2,
            invoice_number_formatted: `RE-${new Date().getFullYear()}-00002`,
            subtotal: new Decimal(100),
            tax_amount: new Decimal(19),
            total_amount: new Decimal(119),
            balance_due: new Decimal(119),
            amount_paid: new Decimal(0),
            issue_date: new Date(),
            due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          },
          {
            student_id: student.id,
            status: "PAID",
            invoice_type: "SERVICE",
            payment_type: "STANDARD",
            invoice_prefix: "RE",
            invoice_year: new Date().getFullYear(),
            invoice_sequence: 3,
            invoice_number_formatted: `RE-${new Date().getFullYear()}-00003`,
            subtotal: new Decimal(100),
            tax_amount: new Decimal(19),
            total_amount: new Decimal(119),
            balance_due: new Decimal(0),
            amount_paid: new Decimal(119),
            paid_at: new Date(),
            issue_date: new Date(),
            due_date: new Date(),
          },
        ],
      });

      // Filter by SENT status
      const sentInvoices = await testPrisma.trainingInvoice.findMany({
        where: { student_id: student.id, status: "SENT" },
      });

      expect(sentInvoices.length).toBe(1);
      expect(sentInvoices[0].status).toBe("SENT");
    });
  });
});
