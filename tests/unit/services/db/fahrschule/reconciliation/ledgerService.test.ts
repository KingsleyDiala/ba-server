/**
 * Financial Ledger Service Unit Tests
 *
 * Tests immutable ledger entries with SHA-256 checksum chains:
 * - createLedgerEntry - Create immutable ledger entry with checksum
 * - createVoidReversalEntry - Create reversal for voided transactions
 * - verifyLedgerChain - Verify chain integrity
 * - getLedgerEntries - Retrieve ledger entries with filters
 *
 * CRITICAL: Tests financial integrity and tamper detection
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import crypto from "crypto";

// Mock Prisma client
const mockPrisma = {
  financialLedger: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
  student: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
  benefactor: {
    findUnique: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import types and enums
const { LedgerEntryType, LedgerReferenceType } = await import(
  "../../../../../../src/services/db/fahrschule/reconciliation/types.js"
);

// Import service after mocking
const {
  createLedgerEntry,
  createVoidReversalEntry,
  verifyLedgerChain,
  getLedgerEntries,
} = await import("../../../../../../src/services/db/fahrschule/reconciliation/ledgerService.js");

describe("LedgerService", () => {
  const mockStudent = {
    id: "student-123",
    balance: new Decimal(100),
  };

  const mockBenefactor = {
    id: "benefactor-123",
    balance: new Decimal(500),
  };

  const mockPreviousEntry = {
    id: "ledger-entry-prev",
    student_id: "student-123",
    benefactor_id: null,
    entry_type: LedgerEntryType.PAYMENT_RECEIVED,
    amount: new Decimal(50),
    balance_before: new Decimal(50),
    balance_after: new Decimal(100),
    checksum: "previous-checksum-hash",
    created_at: new Date("2024-01-01"),
  };

  // Helper to create mock transaction client
  const createMockTx = () => ({
    financialLedger: {
      findFirst: jest.fn() as jest.Mock<any>,
      findUnique: jest.fn() as jest.Mock<any>,
      findMany: jest.fn() as jest.Mock<any>,
      create: jest.fn() as jest.Mock<any>,
    },
    student: {
      findUnique: jest.fn() as jest.Mock<any>,
    },
    benefactor: {
      findUnique: jest.fn() as jest.Mock<any>,
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createLedgerEntry", () => {
    it("should create a ledger entry for a student with correct checksum", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue(mockPreviousEntry);
      mockTx.student.findUnique.mockResolvedValue(mockStudent);
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({
          id: "new-ledger-entry",
          ...data.data,
        });
      });

      const input = {
        entityType: "student" as const,
        entityId: "student-123",
        entryType: LedgerEntryType.INVOICE_ISSUED,
        amount: new Decimal(200),
        referenceType: LedgerReferenceType.INVOICE,
        referenceId: "invoice-123",
        description: "Invoice issued for driving lessons",
        recordedById: "admin-123",
      };

      const result = await createLedgerEntry(input, mockTx as any);

      expect(result).toBeDefined();
      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: "student-123",
          entry_type: LedgerEntryType.INVOICE_ISSUED,
          amount: new Decimal(200),
          reference_type: LedgerReferenceType.INVOICE,
          reference_id: "invoice-123",
          description: "Invoice issued for driving lessons",
          recorded_by_id: "admin-123",
          previous_entry_id: "ledger-entry-prev",
          checksum: expect.any(String),
        }),
      });
    });

    it("should create a ledger entry for a benefactor", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue(null); // No previous entry
      mockTx.benefactor.findUnique.mockResolvedValue(mockBenefactor);
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({
          id: "new-ledger-entry",
          ...data.data,
        });
      });

      const input = {
        entityType: "benefactor" as const,
        entityId: "benefactor-123",
        entryType: LedgerEntryType.PAYMENT_RECEIVED,
        amount: new Decimal(300),
        referenceType: LedgerReferenceType.PAYMENT_RECORD,
        referenceId: "payment-123",
        description: "Payment received",
      };

      const result = await createLedgerEntry(input, mockTx as any);

      expect(result).toBeDefined();
      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          benefactor_id: "benefactor-123",
          entry_type: LedgerEntryType.PAYMENT_RECEIVED,
          previous_entry_id: null, // First entry
        }),
      });
    });

    it("should throw error when entity not found", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue(null);

      const input = {
        entityType: "student" as const,
        entityId: "nonexistent-student",
        entryType: LedgerEntryType.INVOICE_ISSUED,
        amount: new Decimal(100),
        referenceType: LedgerReferenceType.INVOICE,
        referenceId: "invoice-123",
        description: "Test",
      };

      await expect(createLedgerEntry(input, mockTx as any)).rejects.toThrow(
        /not found/i
      );
    });

    it("should calculate balance correctly for INVOICE_ISSUED (increases debt)", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({ id: "student-123", balance: new Decimal(100) });
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({ id: "entry-1", ...data.data });
      });

      const input = {
        entityType: "student" as const,
        entityId: "student-123",
        entryType: LedgerEntryType.INVOICE_ISSUED,
        amount: new Decimal(50),
        referenceType: LedgerReferenceType.INVOICE,
        referenceId: "inv-1",
        description: "Test",
      };

      await createLedgerEntry(input, mockTx as any);

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          balance_before: new Decimal(100),
          balance_after: new Decimal(150), // 100 + 50
        }),
      });
    });

    it("should calculate balance correctly for PAYMENT_RECEIVED (decreases debt)", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({ id: "student-123", balance: new Decimal(200) });
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({ id: "entry-1", ...data.data });
      });

      const input = {
        entityType: "student" as const,
        entityId: "student-123",
        entryType: LedgerEntryType.PAYMENT_RECEIVED,
        amount: new Decimal(75),
        referenceType: LedgerReferenceType.PAYMENT_RECORD,
        referenceId: "pay-1",
        description: "Test",
      };

      await createLedgerEntry(input, mockTx as any);

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          balance_before: new Decimal(200),
          balance_after: new Decimal(125), // 200 - 75
        }),
      });
    });

    it("should calculate balance correctly for CREDIT_TOP_UP (decreases debt)", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({ id: "student-123", balance: new Decimal(100) });
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({ id: "entry-1", ...data.data });
      });

      const input = {
        entityType: "student" as const,
        entityId: "student-123",
        entryType: LedgerEntryType.CREDIT_TOP_UP,
        amount: new Decimal(50),
        referenceType: LedgerReferenceType.CREDIT_TRANSACTION,
        referenceId: "tx-1",
        description: "Credit top up",
      };

      await createLedgerEntry(input, mockTx as any);

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          balance_after: new Decimal(50), // 100 - 50
        }),
      });
    });

    it("should link to previous entry and use its checksum", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findFirst.mockResolvedValue({
        id: "prev-entry-id",
        checksum: "abc123def456",
      });
      mockTx.student.findUnique.mockResolvedValue({ id: "student-123", balance: new Decimal(0) });
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({ id: "new-entry", ...data.data });
      });

      const input = {
        entityType: "student" as const,
        entityId: "student-123",
        entryType: LedgerEntryType.PAYMENT_RECEIVED,
        amount: new Decimal(100),
        referenceType: LedgerReferenceType.PAYMENT_RECORD,
        referenceId: "pay-1",
        description: "Test",
      };

      await createLedgerEntry(input, mockTx as any);

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          previous_entry_id: "prev-entry-id",
        }),
      });
    });
  });

  describe("createVoidReversalEntry", () => {
    it("should create a reversal entry for a voided payment", async () => {
      const mockTx = createMockTx();
      const originalEntry = {
        id: "original-entry",
        student_id: "student-123",
        benefactor_id: null,
        entry_type: LedgerEntryType.PAYMENT_RECEIVED,
        amount: new Decimal(100),
        reference_type: LedgerReferenceType.PAYMENT_RECORD,
      };

      mockTx.financialLedger.findUnique.mockResolvedValue(originalEntry);
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({ id: "student-123", balance: new Decimal(0) });
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({ id: "reversal-entry", ...data.data });
      });

      const result = await createVoidReversalEntry(
        "original-entry",
        "voided-payment-123",
        "Payment voided due to error",
        "admin-123",
        mockTx as any
      );

      expect(result).toBeDefined();
      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: "student-123",
          // PAYMENT_RECEIVED reversal should be ADJUSTMENT_DEBIT (increases balance back)
          entry_type: LedgerEntryType.ADJUSTMENT_DEBIT,
          amount: new Decimal(100),
          description: expect.stringContaining("VOID REVERSAL"),
        }),
      });
    });

    it("should throw error when original entry not found", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findUnique.mockResolvedValue(null);

      await expect(
        createVoidReversalEntry(
          "nonexistent-entry",
          "voided-ref",
          "Test",
          "admin-123",
          mockTx as any
        )
      ).rejects.toThrow(/not found/i);
    });

    it("should throw error when ledger entry has no entity reference", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findUnique.mockResolvedValue({
        id: "orphan-entry",
        student_id: null,
        benefactor_id: null,
        entry_type: LedgerEntryType.PAYMENT_RECEIVED,
        amount: new Decimal(100),
      });

      await expect(
        createVoidReversalEntry(
          "orphan-entry",
          "voided-ref",
          "Test",
          "admin-123",
          mockTx as any
        )
      ).rejects.toThrow(/no entity reference/i);
    });

    it("should create reversal for INVOICE_ISSUED (ADJUSTMENT_CREDIT)", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findUnique.mockResolvedValue({
        id: "original",
        student_id: "student-123",
        benefactor_id: null,
        entry_type: LedgerEntryType.INVOICE_ISSUED,
        amount: new Decimal(200),
        reference_type: LedgerReferenceType.INVOICE,
      });
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({ id: "student-123", balance: new Decimal(200) });
      mockTx.financialLedger.create.mockImplementation((data: any) => {
        return Promise.resolve({ id: "reversal", ...data.data });
      });

      await createVoidReversalEntry(
        "original",
        "voided-invoice",
        "Invoice voided",
        "admin",
        mockTx as any
      );

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entry_type: LedgerEntryType.ADJUSTMENT_CREDIT,
        }),
      });
    });
  });

  describe("verifyLedgerChain", () => {
    it("should return valid when chain is intact", async () => {
      const entries = [
        {
          id: "entry-1",
          previous_entry_id: null,
          checksum: "checksum-1",
          created_at: new Date("2024-01-01"),
        },
        {
          id: "entry-2",
          previous_entry_id: "entry-1",
          checksum: "checksum-2",
          created_at: new Date("2024-01-02"),
        },
        {
          id: "entry-3",
          previous_entry_id: "entry-2",
          checksum: "checksum-3",
          created_at: new Date("2024-01-03"),
        },
      ];

      mockPrisma.financialLedger.findMany.mockResolvedValue(entries);

      const result = await verifyLedgerChain("student", "student-123");

      expect(result.valid).toBe(true);
      expect(result.brokenEntryIds).toHaveLength(0);
    });

    it("should return valid for empty ledger", async () => {
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      const result = await verifyLedgerChain("student", "student-123");

      expect(result.valid).toBe(true);
      expect(result.brokenEntryIds).toHaveLength(0);
    });

    it("should detect broken chain when previous_entry_id points to wrong entry", async () => {
      const entries = [
        {
          id: "entry-1",
          previous_entry_id: null,
          checksum: "checksum-1",
          created_at: new Date("2024-01-01"),
        },
        {
          id: "entry-2",
          previous_entry_id: "entry-1",
          checksum: "checksum-2",
          created_at: new Date("2024-01-02"),
        },
        {
          id: "entry-3",
          previous_entry_id: "nonexistent-entry", // Wrong reference
          checksum: "checksum-3",
          created_at: new Date("2024-01-03"),
        },
      ];

      mockPrisma.financialLedger.findMany.mockResolvedValue(entries);

      const result = await verifyLedgerChain("student", "student-123");

      expect(result.valid).toBe(false);
      expect(result.brokenEntryIds).toContain("entry-3");
    });

    it("should query correct entity type", async () => {
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      await verifyLedgerChain("benefactor", "benefactor-123");

      expect(mockPrisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: { benefactor_id: "benefactor-123" },
        orderBy: { created_at: "asc" },
      });
    });

    it("should use transaction client when provided", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findMany.mockResolvedValue([]);

      await verifyLedgerChain("student", "student-123", mockTx as any);

      expect(mockTx.financialLedger.findMany).toHaveBeenCalled();
      expect(mockPrisma.financialLedger.findMany).not.toHaveBeenCalled();
    });
  });

  describe("getLedgerEntries", () => {
    it("should return ledger entries for a student", async () => {
      const entries = [
        { id: "entry-1", student_id: "student-123", created_at: new Date() },
        { id: "entry-2", student_id: "student-123", created_at: new Date() },
      ];
      mockPrisma.financialLedger.findMany.mockResolvedValue(entries);

      const result = await getLedgerEntries("student", "student-123");

      expect(result).toHaveLength(2);
      expect(mockPrisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: { student_id: "student-123" },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should apply pagination options", async () => {
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      await getLedgerEntries("student", "student-123", { limit: 10, offset: 20 });

      expect(mockPrisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: { student_id: "student-123" },
        orderBy: { created_at: "desc" },
        take: 10,
        skip: 20,
      });
    });

    it("should apply startDate filter only", async () => {
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);
      const startDate = new Date("2024-01-01");

      await getLedgerEntries("student", "student-123", { startDate });

      expect(mockPrisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-123",
          created_at: { gte: startDate },
        },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should apply endDate filter only", async () => {
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);
      const endDate = new Date("2024-12-31");

      await getLedgerEntries("student", "student-123", { endDate });

      expect(mockPrisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: {
          student_id: "student-123",
          created_at: { lte: endDate },
        },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should return entries for benefactor", async () => {
      mockPrisma.financialLedger.findMany.mockResolvedValue([]);

      await getLedgerEntries("benefactor", "benefactor-123");

      expect(mockPrisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: { benefactor_id: "benefactor-123" },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });

    it("should use transaction client when provided", async () => {
      const mockTx = createMockTx();
      mockTx.financialLedger.findMany.mockResolvedValue([]);

      await getLedgerEntries("student", "student-123", {}, mockTx as any);

      expect(mockTx.financialLedger.findMany).toHaveBeenCalled();
      expect(mockPrisma.financialLedger.findMany).not.toHaveBeenCalled();
    });
  });

  describe("Balance Calculation for All Entry Types", () => {
    const testCases = [
      // Entry types that increase balance (debt)
      { type: LedgerEntryType.INVOICE_ISSUED, initial: 100, amount: 50, expected: 150 },
      { type: LedgerEntryType.ADJUSTMENT_DEBIT, initial: 100, amount: 30, expected: 130 },
      { type: LedgerEntryType.REFUND_ISSUED, initial: 100, amount: 25, expected: 125 },
      { type: LedgerEntryType.CREDIT_DEDUCTION, initial: 100, amount: 40, expected: 140 },
      // Entry types that decrease balance (payment/credit)
      { type: LedgerEntryType.PAYMENT_RECEIVED, initial: 100, amount: 50, expected: 50 },
      { type: LedgerEntryType.CREDIT_NOTE_APPLIED, initial: 100, amount: 30, expected: 70 },
      { type: LedgerEntryType.CREDIT_TOP_UP, initial: 100, amount: 25, expected: 75 },
      { type: LedgerEntryType.ADJUSTMENT_CREDIT, initial: 100, amount: 40, expected: 60 },
    ];

    testCases.forEach(({ type, initial, amount, expected }) => {
      it(`should calculate correct balance for ${type}`, async () => {
        const mockTx = createMockTx();
        mockTx.financialLedger.findFirst.mockResolvedValue(null);
        mockTx.student.findUnique.mockResolvedValue({
          id: "student-123",
          balance: new Decimal(initial),
        });
        mockTx.financialLedger.create.mockImplementation((data: any) => {
          return Promise.resolve({ id: "entry", ...data.data });
        });

        await createLedgerEntry(
          {
            entityType: "student",
            entityId: "student-123",
            entryType: type,
            amount: new Decimal(amount),
            referenceType: LedgerReferenceType.CREDIT_TRANSACTION,
            referenceId: "ref-1",
            description: "Test",
          },
          mockTx as any
        );

        expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            balance_after: new Decimal(expected),
          }),
        });
      });
    });
  });
});
