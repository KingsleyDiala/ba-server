import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// ============================================================================
// Discrepancy Service Tests
// Tests for managing financial discrepancy records
// ============================================================================

// Mock Prisma client
const mockFinancialDiscrepancy = {
  findMany: jest.fn(),
  findUnique: jest.fn(),
  count: jest.fn(),
  groupBy: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
};
const mockAccount = {
  findUnique: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    financialDiscrepancy: mockFinancialDiscrepancy,
    account: mockAccount,
  },
}));

describe("Discrepancy Service", () => {
  let discrepancyService: typeof import("../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js");

  const mockDiscrepancy = {
    id: "disc-1",
    entity_type: "STUDENT",
    entity_id: "student-1",
    discrepancy_type: "BALANCE_MISMATCH",
    status: "PENDING",
    stored_value: 100,
    calculated_value: 80,
    difference: 20,
    description: "Balance mismatch",
    detected_at: new Date(),
    resolved_at: null,
    resolved_by: null,
  };

  beforeAll(async () => {
    discrepancyService = await import(
      "../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // listDiscrepancies Tests
  // ==========================================================================

  describe("listDiscrepancies", () => {
    it("should list discrepancies with default pagination", async () => {
      mockFinancialDiscrepancy.findMany.mockResolvedValueOnce([mockDiscrepancy]);
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(1);

      const result = await discrepancyService.listDiscrepancies();

      expect(result.data).toHaveLength(1);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.pageSize).toBe(20);
      expect(result.pagination.total).toBe(1);
      expect(result.pagination.totalPages).toBe(1);
    });

    it("should filter by entity type", async () => {
      mockFinancialDiscrepancy.findMany.mockResolvedValueOnce([]);
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(0);

      await discrepancyService.listDiscrepancies({ entityType: "STUDENT" });

      expect(mockFinancialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            entity_type: "STUDENT",
          }),
        })
      );
    });

    it("should filter by status", async () => {
      mockFinancialDiscrepancy.findMany.mockResolvedValueOnce([]);
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(0);

      await discrepancyService.listDiscrepancies({ status: "PENDING" });

      expect(mockFinancialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "PENDING",
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      const startDate = new Date("2025-01-01");
      const endDate = new Date("2025-01-31");
      mockFinancialDiscrepancy.findMany.mockResolvedValueOnce([]);
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(0);

      await discrepancyService.listDiscrepancies({ startDate, endDate });

      expect(mockFinancialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            detected_at: {
              gte: startDate,
              lte: endDate,
            },
          }),
        })
      );
    });

    it("should filter by reconciliation run ID", async () => {
      mockFinancialDiscrepancy.findMany.mockResolvedValueOnce([]);
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(0);

      await discrepancyService.listDiscrepancies({ reconciliationRunId: "run-123" });

      expect(mockFinancialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            reconciliation_run_id: "run-123",
          }),
        })
      );
    });

    it("should handle custom pagination", async () => {
      mockFinancialDiscrepancy.findMany.mockResolvedValueOnce([]);
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(50);

      const result = await discrepancyService.listDiscrepancies({ page: 2, pageSize: 10 });

      expect(mockFinancialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10, // (page 2 - 1) * 10
          take: 10,
        })
      );
      expect(result.pagination.page).toBe(2);
      expect(result.pagination.pageSize).toBe(10);
      expect(result.pagination.totalPages).toBe(5);
    });
  });

  // ==========================================================================
  // getDiscrepancy Tests
  // ==========================================================================

  describe("getDiscrepancy", () => {
    it("should return discrepancy with relations", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);

      const result = await discrepancyService.getDiscrepancy("disc-1");

      expect(result).toEqual(mockDiscrepancy);
      expect(mockFinancialDiscrepancy.findUnique).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        include: expect.objectContaining({
          resolved_by: expect.any(Object),
          reconciliation_run: expect.any(Object),
        }),
      });
    });

    it("should return null when not found", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(null);

      const result = await discrepancyService.getDiscrepancy("nonexistent");

      expect(result).toBeNull();
    });
  });

  // ==========================================================================
  // updateDiscrepancy Tests
  // ==========================================================================

  describe("updateDiscrepancy", () => {
    it("should update discrepancy status", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockFinancialDiscrepancy.update.mockResolvedValueOnce({
        ...mockDiscrepancy,
        status: "RESOLVED",
      });

      const result = await discrepancyService.updateDiscrepancy("disc-1", {
        status: "RESOLVED",
      });

      expect(result?.status).toBe("RESOLVED");
      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.objectContaining({
          status: "RESOLVED",
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should return null when discrepancy not found", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(null);

      const result = await discrepancyService.updateDiscrepancy("nonexistent", {
        status: "RESOLVED",
      });

      expect(result).toBeNull();
      expect(mockFinancialDiscrepancy.update).not.toHaveBeenCalled();
    });

    it("should set resolved_at for RESOLVED status", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockFinancialDiscrepancy.update.mockResolvedValueOnce(mockDiscrepancy);

      await discrepancyService.updateDiscrepancy("disc-1", { status: "RESOLVED" });

      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.objectContaining({
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should set resolved_at for ACKNOWLEDGED status", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockFinancialDiscrepancy.update.mockResolvedValueOnce(mockDiscrepancy);

      await discrepancyService.updateDiscrepancy("disc-1", { status: "ACKNOWLEDGED" });

      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.objectContaining({
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should set resolved_at for FALSE_POSITIVE status", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockFinancialDiscrepancy.update.mockResolvedValueOnce(mockDiscrepancy);

      await discrepancyService.updateDiscrepancy("disc-1", { status: "FALSE_POSITIVE" });

      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.objectContaining({
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should add resolution notes", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockFinancialDiscrepancy.update.mockResolvedValueOnce(mockDiscrepancy);

      await discrepancyService.updateDiscrepancy("disc-1", {
        status: "RESOLVED",
        resolutionNotes: "Fixed manually",
      });

      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.objectContaining({
          resolution_notes: "Fixed manually",
        }),
      });
    });

    it("should connect resolved_by when account exists", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockAccount.findUnique.mockResolvedValueOnce({ id: "admin-1" });
      mockFinancialDiscrepancy.update.mockResolvedValueOnce(mockDiscrepancy);

      await discrepancyService.updateDiscrepancy("disc-1", {
        status: "RESOLVED",
        resolvedById: "admin-1",
      });

      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.objectContaining({
          resolved_by: { connect: { id: "admin-1" } },
        }),
      });
    });

    it("should not connect resolved_by when account does not exist", async () => {
      mockFinancialDiscrepancy.findUnique.mockResolvedValueOnce(mockDiscrepancy);
      mockAccount.findUnique.mockResolvedValueOnce(null);
      mockFinancialDiscrepancy.update.mockResolvedValueOnce(mockDiscrepancy);

      await discrepancyService.updateDiscrepancy("disc-1", {
        status: "RESOLVED",
        resolvedById: "nonexistent",
      });

      expect(mockFinancialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "disc-1" },
        data: expect.not.objectContaining({
          resolved_by: expect.anything(),
        }),
      });
    });
  });

  // ==========================================================================
  // getDiscrepancyStats Tests
  // ==========================================================================

  describe("getDiscrepancyStats", () => {
    it("should return statistics", async () => {
      mockFinancialDiscrepancy.count
        .mockResolvedValueOnce(5) // pending
        .mockResolvedValueOnce(3) // under review
        .mockResolvedValueOnce(2); // resolved today
      mockFinancialDiscrepancy.groupBy
        .mockResolvedValueOnce([
          { entity_type: "STUDENT", _count: { id: 4 } },
          { entity_type: "INVOICE", _count: { id: 4 } },
        ])
        .mockResolvedValueOnce([
          { discrepancy_type: "BALANCE_MISMATCH", _count: { id: 6 } },
          { discrepancy_type: "APPOINTMENT_PRICE_ERROR", _count: { id: 2 } },
        ]);

      const result = await discrepancyService.getDiscrepancyStats();

      expect(result.pending).toBe(5);
      expect(result.underReview).toBe(3);
      expect(result.resolvedToday).toBe(2);
      expect(result.totalUnresolved).toBe(8); // 5 + 3
      expect(result.byEntityType).toEqual({
        STUDENT: 4,
        INVOICE: 4,
      });
      expect(result.byDiscrepancyType).toEqual({
        BALANCE_MISMATCH: 6,
        APPOINTMENT_PRICE_ERROR: 2,
      });
    });
  });

  // ==========================================================================
  // hasUnresolvedDiscrepancies Tests
  // ==========================================================================

  describe("hasUnresolvedDiscrepancies", () => {
    it("should return true when unresolved discrepancies exist", async () => {
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(2);

      const result = await discrepancyService.hasUnresolvedDiscrepancies(
        "STUDENT",
        "student-1"
      );

      expect(result).toBe(true);
      expect(mockFinancialDiscrepancy.count).toHaveBeenCalledWith({
        where: {
          entity_type: "STUDENT",
          entity_id: "student-1",
          status: { in: ["PENDING", "UNDER_REVIEW"] },
        },
      });
    });

    it("should return false when no unresolved discrepancies", async () => {
      mockFinancialDiscrepancy.count.mockResolvedValueOnce(0);

      const result = await discrepancyService.hasUnresolvedDiscrepancies(
        "INVOICE",
        "inv-1"
      );

      expect(result).toBe(false);
    });
  });

  // ==========================================================================
  // bulkUpdateDiscrepancyStatus Tests
  // ==========================================================================

  describe("bulkUpdateDiscrepancyStatus", () => {
    it("should bulk update discrepancy status", async () => {
      mockFinancialDiscrepancy.updateMany.mockResolvedValueOnce({ count: 3 });

      const result = await discrepancyService.bulkUpdateDiscrepancyStatus(
        ["disc-1", "disc-2", "disc-3"],
        "RESOLVED",
        "admin-1",
        "Bulk resolved"
      );

      expect(result.updated).toBe(3);
      expect(mockFinancialDiscrepancy.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["disc-1", "disc-2", "disc-3"] } },
        data: expect.objectContaining({
          status: "RESOLVED",
          resolution_notes: "Bulk resolved",
          resolved_by_id: "admin-1",
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should set resolved_at only for resolution statuses", async () => {
      mockFinancialDiscrepancy.updateMany.mockResolvedValueOnce({ count: 2 });

      await discrepancyService.bulkUpdateDiscrepancyStatus(
        ["disc-1", "disc-2"],
        "UNDER_REVIEW"
      );

      expect(mockFinancialDiscrepancy.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["disc-1", "disc-2"] } },
        data: expect.objectContaining({
          status: "UNDER_REVIEW",
          resolved_at: undefined,
        }),
      });
    });

    it("should handle empty array", async () => {
      mockFinancialDiscrepancy.updateMany.mockResolvedValueOnce({ count: 0 });

      const result = await discrepancyService.bulkUpdateDiscrepancyStatus([], "RESOLVED");

      expect(result.updated).toBe(0);
    });
  });
});
