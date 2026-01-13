import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";
import {
  LedgerEntryType,
  LedgerReferenceType,
} from "@prisma/client";

// Mock prisma
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    financialLedger: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    student: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    benefactor: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

// Import after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  createLedgerEntry,
  verifyLedgerChain,
  getLedgerEntries,
} = await import(
  "../../../../../src/services/db/fahrschule/reconciliation/ledgerService.js"
);

describe("Ledger Service", () => {
  let mockTx: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockTx = {
      financialLedger: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      student: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      benefactor: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
  });

  describe("createLedgerEntry", () => {
    it("should create a ledger entry with correct balance calculation for PAYMENT_RECEIVED", async () => {
      // No previous entry (first entry)
      mockTx.financialLedger.findFirst.mockResolvedValue(null);

      // Student has balance of 200 (owes money)
      mockTx.student.findUnique.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(200),
      });

      const newEntry = {
        id: "entry-1",
        student_id: "student-123",
        entry_type: LedgerEntryType.PAYMENT_RECEIVED,
        amount: new Decimal(50),
        balance_before: new Decimal(200),
        balance_after: new Decimal(150),
        reference_type: LedgerReferenceType.PAYMENT_RECORD,
        reference_id: "payment-123",
        checksum: expect.any(String),
      };

      mockTx.financialLedger.create.mockResolvedValue(newEntry);

      const result = await createLedgerEntry(
        {
          entityType: "student",
          entityId: "student-123",
          entryType: LedgerEntryType.PAYMENT_RECEIVED,
          amount: new Decimal(50),
          referenceType: LedgerReferenceType.PAYMENT_RECORD,
          referenceId: "payment-123",
          description: "Payment received",
        },
        mockTx
      );

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          student_id: "student-123",
          entry_type: LedgerEntryType.PAYMENT_RECEIVED,
          amount: new Decimal(50),
          balance_before: new Decimal(200),
          balance_after: new Decimal(150), // 200 - 50 = 150
        }),
      });

      expect(result).toEqual(newEntry);
    });

    it("should create a ledger entry for INVOICE_ISSUED (increases balance)", async () => {
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(0),
      });
      mockTx.financialLedger.create.mockResolvedValue({});

      await createLedgerEntry(
        {
          entityType: "student",
          entityId: "student-123",
          entryType: LedgerEntryType.INVOICE_ISSUED,
          amount: new Decimal(100),
          referenceType: LedgerReferenceType.INVOICE,
          referenceId: "invoice-123",
          description: "Invoice issued",
        },
        mockTx
      );

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          balance_before: new Decimal(0),
          balance_after: new Decimal(100), // 0 + 100 = 100 (debt increased)
        }),
      });
    });

    it("should create a ledger entry for CREDIT_TOP_UP (decreases balance)", async () => {
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.student.findUnique.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(50),
      });
      mockTx.financialLedger.create.mockResolvedValue({});

      await createLedgerEntry(
        {
          entityType: "student",
          entityId: "student-123",
          entryType: LedgerEntryType.CREDIT_TOP_UP,
          amount: new Decimal(100),
          referenceType: LedgerReferenceType.CREDIT_TRANSACTION,
          referenceId: "tx-123",
          description: "Credit top-up",
        },
        mockTx
      );

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          balance_before: new Decimal(50),
          balance_after: new Decimal(-50), // 50 - 100 = -50 (credit available)
        }),
      });
    });

    it("should chain entries with previous entry checksum", async () => {
      const previousEntry = {
        id: "prev-entry-1",
        checksum: "abc123previouschecksum",
      };

      mockTx.financialLedger.findFirst.mockResolvedValue(previousEntry);
      mockTx.student.findUnique.mockResolvedValue({
        id: "student-123",
        balance: new Decimal(100),
      });
      mockTx.financialLedger.create.mockResolvedValue({});

      await createLedgerEntry(
        {
          entityType: "student",
          entityId: "student-123",
          entryType: LedgerEntryType.PAYMENT_RECEIVED,
          amount: new Decimal(50),
          referenceType: LedgerReferenceType.PAYMENT_RECORD,
          referenceId: "payment-123",
          description: "Payment received",
        },
        mockTx
      );

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          previous_entry_id: "prev-entry-1",
        }),
      });
    });

    it("should create benefactor ledger entry", async () => {
      mockTx.financialLedger.findFirst.mockResolvedValue(null);
      mockTx.benefactor.findUnique.mockResolvedValue({
        id: "benefactor-456",
        balance: new Decimal(1000),
      });
      mockTx.financialLedger.create.mockResolvedValue({});

      await createLedgerEntry(
        {
          entityType: "benefactor",
          entityId: "benefactor-456",
          entryType: LedgerEntryType.PAYMENT_RECEIVED,
          amount: new Decimal(500),
          referenceType: LedgerReferenceType.PAYMENT_RECORD,
          referenceId: "payment-456",
          description: "Benefactor payment",
        },
        mockTx
      );

      expect(mockTx.financialLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          benefactor_id: "benefactor-456",
          balance_before: new Decimal(1000),
          balance_after: new Decimal(500), // 1000 - 500 = 500
        }),
      });

      // Verify benefactor was looked up (not student)
      expect(mockTx.benefactor.findUnique).toHaveBeenCalledWith({
        where: { id: "benefactor-456" },
      });
      expect(mockTx.student.findUnique).not.toHaveBeenCalled();
    });
  });

  describe("verifyLedgerChain", () => {
    it("should return valid for correct chain", async () => {
      const entries = [
        {
          id: "entry-1",
          previous_entry_id: null,
          checksum: "genesis-checksum",
        },
        {
          id: "entry-2",
          previous_entry_id: "entry-1",
          checksum: "second-checksum",
        },
      ];

      prisma.financialLedger.findMany.mockResolvedValue(entries);

      const result = await verifyLedgerChain("student", "student-123");

      expect(result.valid).toBe(true);
      expect(result.brokenEntryIds).toHaveLength(0);
    });

    it("should return empty chain as valid", async () => {
      prisma.financialLedger.findMany.mockResolvedValue([]);

      const result = await verifyLedgerChain("student", "student-123");

      expect(result.valid).toBe(true);
      expect(result.brokenEntryIds).toHaveLength(0);
    });

    it("should detect broken chain", async () => {
      const entries = [
        {
          id: "entry-1",
          previous_entry_id: null,
          checksum: "genesis-checksum",
        },
        {
          id: "entry-2",
          previous_entry_id: "wrong-entry-id", // Chain is broken!
          checksum: "second-checksum",
        },
      ];

      prisma.financialLedger.findMany.mockResolvedValue(entries);

      const result = await verifyLedgerChain("student", "student-123");

      expect(result.valid).toBe(false);
      expect(result.brokenEntryIds).toContain("entry-2");
    });
  });

  describe("getLedgerEntries", () => {
    it("should return ledger entries with pagination", async () => {
      const mockEntries = [
        {
          id: "entry-1",
          entry_type: LedgerEntryType.PAYMENT_RECEIVED,
          amount: new Decimal(100),
          created_at: new Date(),
        },
        {
          id: "entry-2",
          entry_type: LedgerEntryType.INVOICE_ISSUED,
          amount: new Decimal(200),
          created_at: new Date(),
        },
      ];

      prisma.financialLedger.findMany.mockResolvedValue(mockEntries);

      const result = await getLedgerEntries("student", "student-123", { limit: 10, offset: 0 });

      expect(result).toHaveLength(2);
      expect(prisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: { student_id: "student-123" },
        orderBy: { created_at: "desc" },
        take: 10,
        skip: 0,
      });
    });

    it("should handle benefactor ledger entries", async () => {
      prisma.financialLedger.findMany.mockResolvedValue([]);

      await getLedgerEntries("benefactor", "benefactor-456");

      expect(prisma.financialLedger.findMany).toHaveBeenCalledWith({
        where: { benefactor_id: "benefactor-456" },
        orderBy: { created_at: "desc" },
        take: 50,
        skip: 0,
      });
    });
  });
});
