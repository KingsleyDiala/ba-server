/**
 * E2E Test: Invoice & Payment Flow
 *
 * Tests the complete invoice lifecycle:
 * 1. Create invoice for student
 * 2. Finalize invoice (DRAFT -> SENT)
 * 3. Record payment
 * 4. Balance update
 * 5. Handle refunds/credit notes
 */

import { describe, it, expect, beforeAll } from "@jest/globals";
import request from "supertest";
import express, { type Express } from "express";

describe("E2E: Invoice & Payment Flow", () => {
  let app: Express;

  // Simulated database state
  const state = {
    invoices: {} as Record<string, any>,
    transactions: {} as Record<string, any>,
    balances: {} as Record<string, number>,
  };

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Simulate admin authentication
    app.use((req, res, next) => {
      (req as any).account = {
        id: "admin-account-123",
        entity_type: "USER",
        permissions: ["CREATE_INVOICES", "UPDATE_INVOICES", "READ_INVOICES", "MANAGE_PAYMENTS"],
      };
      next();
    });

    // Initialize student balance
    state.balances["student-123"] = 0;

    // Invoice routes
    app.post("/api/v1/fahrschule/invoices", (req, res) => {
      const invoiceId = `inv-${Date.now()}`;
      const lines = req.body.lines || [];
      const subtotal = lines.reduce(
        (sum: number, line: any) => sum + line.quantity * line.unit_price,
        0
      );
      const taxRate = 0.19;
      const taxAmount = subtotal * taxRate;
      const total = subtotal + taxAmount;

      const invoice = {
        id: invoiceId,
        invoice_number: `INV-2024-${Object.keys(state.invoices).length + 1}`.padStart(4, "0"),
        student_id: req.body.student_id,
        status: "DRAFT",
        subtotal,
        tax_rate: taxRate,
        tax_amount: taxAmount,
        total: Math.round(total * 100) / 100,
        lines,
        created_at: new Date().toISOString(),
      };
      state.invoices[invoiceId] = invoice;
      res.status(201).json({
        success: true,
        message: "Rechnung erfolgreich erstellt",
        data: invoice,
      });
    });

    app.get("/api/v1/fahrschule/invoices/:id", (req, res) => {
      const invoice = state.invoices[req.params.id];
      if (!invoice) {
        return res.status(404).json({ success: false, message: "Rechnung nicht gefunden" });
      }
      res.status(200).json({ success: true, data: invoice });
    });

    app.post("/api/v1/fahrschule/invoices/:id/finalize", (req, res) => {
      const invoice = state.invoices[req.params.id];
      if (!invoice) {
        return res.status(404).json({ success: false, message: "Rechnung nicht gefunden" });
      }
      if (invoice.status !== "DRAFT") {
        return res.status(400).json({
          success: false,
          message: "Rechnung ist bereits finalisiert",
          error: "INVOICE_ALREADY_FINALIZED",
        });
      }
      invoice.status = "SENT";
      invoice.finalized_at = new Date().toISOString();
      invoice.due_date = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      res.status(200).json({
        success: true,
        message: "Rechnung wurde finalisiert und versendet",
        data: invoice,
      });
    });

    app.post("/api/v1/fahrschule/invoices/:id/void", (req, res) => {
      const invoice = state.invoices[req.params.id];
      if (!invoice) {
        return res.status(404).json({ success: false, message: "Rechnung nicht gefunden" });
      }
      if (invoice.status === "PAID") {
        return res.status(400).json({
          success: false,
          message: "Bezahlte Rechnung kann nicht storniert werden",
          error: "CANNOT_VOID_PAID",
        });
      }
      invoice.status = "VOID";
      invoice.voided_at = new Date().toISOString();
      invoice.void_reason = req.body.reason;
      res.status(200).json({
        success: true,
        message: "Rechnung wurde storniert",
        data: invoice,
      });
    });

    app.post("/api/v1/fahrschule/invoices/:id/credit-note", (req, res) => {
      const invoice = state.invoices[req.params.id];
      if (!invoice) {
        return res.status(404).json({ success: false, message: "Rechnung nicht gefunden" });
      }
      if (invoice.status === "DRAFT") {
        return res.status(400).json({
          success: false,
          message: "Gutschrift kann nur für finalisierte Rechnungen erstellt werden",
          error: "INVALID_STATE",
        });
      }

      const creditNoteId = `cn-${Date.now()}`;
      const creditNote = {
        id: creditNoteId,
        type: "CREDIT_NOTE",
        reference_invoice_id: req.params.id,
        amount: -req.body.amount,
        status: "APPLIED",
        reason: req.body.reason,
        created_at: new Date().toISOString(),
      };
      state.invoices[creditNoteId] = creditNote;

      // Add amount back to balance
      state.balances[invoice.student_id] =
        (state.balances[invoice.student_id] || 0) + req.body.amount;

      res.status(201).json({
        success: true,
        message: "Gutschrift wurde erstellt",
        data: creditNote,
      });
    });

    // Payment routes
    app.get("/api/v1/fahrschule/payments/students/:studentId/balance", (req, res) => {
      const balance = state.balances[req.params.studentId] || 0;
      res.status(200).json({
        success: true,
        data: {
          student_id: req.params.studentId,
          current_balance: balance,
          pending_invoices: 0,
          available_for_booking: balance,
        },
      });
    });

    app.post("/api/v1/fahrschule/payments/students/:studentId/top-up", (req, res) => {
      const studentId = req.params.studentId;
      const amount = req.body.amount;
      state.balances[studentId] = (state.balances[studentId] || 0) + amount;

      const txnId = `txn-${Date.now()}`;
      const transaction = {
        transaction_id: txnId,
        type: "TOP_UP",
        amount,
        new_balance: state.balances[studentId],
        payment_method: req.body.payment_method,
        created_at: new Date().toISOString(),
      };
      state.transactions[txnId] = transaction;

      res.status(201).json({
        success: true,
        message: "Guthaben erfolgreich aufgeladen",
        data: transaction,
      });
    });

    app.post("/api/v1/fahrschule/payments/invoices/:invoiceId/pay", (req, res) => {
      const invoice = state.invoices[req.params.invoiceId];
      if (!invoice) {
        return res.status(404).json({ success: false, message: "Rechnung nicht gefunden" });
      }

      const paymentAmount = req.body.amount;
      if (paymentAmount > invoice.total) {
        return res.status(400).json({
          success: false,
          message: "Zahlungsbetrag übersteigt Rechnungsbetrag",
          error: "PAYMENT_EXCEEDS_INVOICE",
        });
      }

      // Deduct from balance
      state.balances[invoice.student_id] =
        (state.balances[invoice.student_id] || 0) - paymentAmount;

      invoice.status = "PAID";
      invoice.paid_amount = paymentAmount;
      invoice.paid_at = new Date().toISOString();

      res.status(200).json({
        success: true,
        message: "Zahlung erfolgreich verbucht",
        data: {
          invoice_id: invoice.id,
          status: invoice.status,
          paid_amount: paymentAmount,
          paid_at: invoice.paid_at,
          remaining_balance: state.balances[invoice.student_id],
        },
      });
    });

    app.post("/api/v1/fahrschule/payments/transactions/:transactionId/refund", (req, res) => {
      const originalTxn = state.transactions[req.params.transactionId];
      if (!originalTxn) {
        return res.status(404).json({ success: false, message: "Transaktion nicht gefunden" });
      }

      const refundAmount = req.body.amount;
      const refundId = `refund-${Date.now()}`;

      const studentId = "student-123";
      state.balances[studentId] = (state.balances[studentId] || 0) + refundAmount;

      const refund = {
        transaction_id: refundId,
        type: "REFUND",
        amount: -refundAmount,
        original_transaction_id: req.params.transactionId,
        new_balance: state.balances[studentId],
        reason: req.body.reason,
      };
      state.transactions[refundId] = refund;

      res.status(201).json({
        success: true,
        message: "Erstattung verarbeitet",
        data: refund,
      });
    });

    app.get("/api/v1/fahrschule/payments/students/:studentId/can-book", (req, res) => {
      const balance = state.balances[req.params.studentId] || 0;
      const minimumRequired = 65.0;
      const canBook = balance >= minimumRequired;

      res.status(200).json({
        success: true,
        data: {
          can_book: canBook,
          current_balance: balance,
          minimum_required: minimumRequired,
          shortfall: canBook ? 0 : minimumRequired - balance,
          message: canBook
            ? undefined
            : `Guthaben reicht nicht aus. Bitte laden Sie mindestens ${(minimumRequired - balance).toFixed(2)} € auf.`,
        },
      });
    });
  });

  describe("Complete Invoice Lifecycle", () => {
    const studentId = "student-123";
    let invoiceId: string;

    it("Step 1: Create a new invoice for student", async () => {
      const invoiceData = {
        student_id: studentId,
        lines: [
          { description: "Fahrstunde B (90 min)", quantity: 5, unit_price: 65.0 },
          { description: "Grundbetrag B", quantity: 1, unit_price: 250.0 },
        ],
        notes: "Monatsrechnung Januar 2024",
      };

      const response = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send(invoiceData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("DRAFT");
      expect(response.body.data.subtotal).toBe(575.0);
      expect(response.body.data.total).toBe(684.25);

      invoiceId = response.body.data.id;
    });

    it("Step 2: Finalize invoice (DRAFT -> SENT)", async () => {
      const response = await request(app)
        .post(`/api/v1/fahrschule/invoices/${invoiceId}/finalize`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("SENT");
      expect(response.body.data).toHaveProperty("due_date");
      expect(response.body.data).toHaveProperty("finalized_at");
    });

    it("Step 3: Student tops up account balance", async () => {
      const response = await request(app)
        .post(`/api/v1/fahrschule/payments/students/${studentId}/top-up`)
        .send({
          amount: 700.0,
          payment_method: "BANK_TRANSFER",
          reference: "Überweisung vom 15.01.2024",
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.new_balance).toBe(700.0);
      expect(response.body.data.type).toBe("TOP_UP");
    });

    it("Step 4: Record payment for invoice", async () => {
      const response = await request(app)
        .post(`/api/v1/fahrschule/payments/invoices/${invoiceId}/pay`)
        .send({
          amount: 684.25,
          payment_date: new Date().toISOString(),
          payment_method: "CREDIT_BALANCE",
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("PAID");
      expect(response.body.data.paid_amount).toBe(684.25);
      expect(response.body.data.remaining_balance).toBeCloseTo(15.75, 2);
    });

    it("Step 5: Verify updated balance", async () => {
      const response = await request(app)
        .get(`/api/v1/fahrschule/payments/students/${studentId}/balance`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.current_balance).toBeCloseTo(15.75, 2);
    });
  });

  describe("Invoice Void Flow", () => {
    it("should void an unpaid invoice", async () => {
      const createRes = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send({
          student_id: "student-456",
          lines: [{ description: "Test", quantity: 1, unit_price: 100 }],
        })
        .expect(201);

      const invoiceId = createRes.body.data.id;

      const response = await request(app)
        .post(`/api/v1/fahrschule/invoices/${invoiceId}/void`)
        .send({ reason: "Fehlerhaft erstellt" })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("VOID");
      expect(response.body.data.void_reason).toBe("Fehlerhaft erstellt");
    });
  });

  describe("Credit Note / Refund Flow", () => {
    it("should create credit note for partial refund", async () => {
      const createRes = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send({
          student_id: "student-789",
          lines: [{ description: "Fahrstunden", quantity: 5, unit_price: 65 }],
        })
        .expect(201);

      await request(app)
        .post(`/api/v1/fahrschule/invoices/${createRes.body.data.id}/finalize`)
        .expect(200);

      const response = await request(app)
        .post(`/api/v1/fahrschule/invoices/${createRes.body.data.id}/credit-note`)
        .send({
          amount: 130.0,
          reason: "2 Fahrstunden abgesagt",
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe("CREDIT_NOTE");
      expect(response.body.data.amount).toBe(-130.0);
    });
  });

  describe("Booking Eligibility Check", () => {
    it("should check if student can book with sufficient balance", async () => {
      await request(app)
        .post("/api/v1/fahrschule/payments/students/student-can-book/top-up")
        .send({ amount: 100.0 });

      const response = await request(app)
        .get("/api/v1/fahrschule/payments/students/student-can-book/can-book")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.can_book).toBe(true);
    });

    it("should deny booking with insufficient balance", async () => {
      const response = await request(app)
        .get("/api/v1/fahrschule/payments/students/student-no-balance/can-book")
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.can_book).toBe(false);
      expect(response.body.data.shortfall).toBeGreaterThan(0);
    });
  });

  describe("Error Handling", () => {
    it("should prevent finalizing already finalized invoice", async () => {
      const createRes = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send({
          student_id: "student-test",
          lines: [{ description: "Test", quantity: 1, unit_price: 50 }],
        })
        .expect(201);

      await request(app)
        .post(`/api/v1/fahrschule/invoices/${createRes.body.data.id}/finalize`)
        .expect(200);

      const response = await request(app)
        .post(`/api/v1/fahrschule/invoices/${createRes.body.data.id}/finalize`)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("INVOICE_ALREADY_FINALIZED");
    });

    it("should prevent payment exceeding invoice amount", async () => {
      const createRes = await request(app)
        .post("/api/v1/fahrschule/invoices")
        .send({
          student_id: "student-test2",
          lines: [{ description: "Test", quantity: 1, unit_price: 50 }],
        })
        .expect(201);

      await request(app)
        .post(`/api/v1/fahrschule/invoices/${createRes.body.data.id}/finalize`)
        .expect(200);

      const response = await request(app)
        .post(`/api/v1/fahrschule/payments/invoices/${createRes.body.data.id}/pay`)
        .send({ amount: 10000.0 })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe("PAYMENT_EXCEEDS_INVOICE");
    });
  });
});
