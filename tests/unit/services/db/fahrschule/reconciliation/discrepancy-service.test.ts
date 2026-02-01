import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  financialDiscrepancy: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    groupBy: jest.fn(),
  },
  account: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("@/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

describe("Discrepancy Service", () => {
  let listDiscrepancies: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js").listDiscrepancies;
  let getDiscrepancy: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js").getDiscrepancy;
  let updateDiscrepancy: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js").updateDiscrepancy;
  let getDiscrepancyStats: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js").getDiscrepancyStats;
  let hasUnresolvedDiscrepancies: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js").hasUnresolvedDiscrepancies;
  let bulkUpdateDiscrepancyStatus: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js").bulkUpdateDiscrepancyStatus;
  let DiscrepancyStatus: typeof import("../../../../../../src/services/db/fahrschule/reconciliation/types.js").DiscrepancyStatus;

  const mockDiscrepancy = {
    id: "discrepancy-1",
    entity_type: "STUDENT",
    entity_id: "student-1",
    discrepancy_type: "BALANCE_MISMATCH",
    status: "PENDING",
    expected_amount: 100.0,
    actual_amount: 90.0,
    difference: 10.0,
    detected_at: new Date("2024-01-15T10:00:00Z"),
    resolved_at: null,
    resolution_notes: null,
    resolved_by_id: null,
    reconciliation_run_id: "run-1",
    metadata: {},
    resolved_by: null,
    reconciliation_run: {
      id: "run-1",
      run_type: "FULL",
      triggered_by: "SCHEDULED",
      started_at: new Date("2024-01-15T09:00:00Z"),
    },
  };

  beforeAll(async () => {
    const module = await import(
      "../../../../../../src/services/db/fahrschule/reconciliation/discrepancyService.js"
    );
    listDiscrepancies = module.listDiscrepancies;
    getDiscrepancy = module.getDiscrepancy;
    updateDiscrepancy = module.updateDiscrepancy;
    getDiscrepancyStats = module.getDiscrepancyStats;
    hasUnresolvedDiscrepancies = module.hasUnresolvedDiscrepancies;
    bulkUpdateDiscrepancyStatus = module.bulkUpdateDiscrepancyStatus;

    const types = await import(
      "../../../../../../src/services/db/fahrschule/reconciliation/types.js"
    );
    DiscrepancyStatus = types.DiscrepancyStatus;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("listDiscrepancies", () => {
    it("should return paginated discrepancies with default options", async () => {
      const mockData = [mockDiscrepancy];
      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue(mockData);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(1);

      const result = await listDiscrepancies();

      expect(result.data).toEqual(mockData);
      expect(result.pagination).toEqual({
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
      });
      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { detected_at: "desc" },
        skip: 0,
        take: 20,
        include: {
          resolved_by: {
            select: { id: true, email: true },
          },
          reconciliation_run: {
            select: {
              id: true,
              run_type: true,
              triggered_by: true,
              started_at: true,
            },
          },
        },
      });
    });

    it("should filter by entity type", async () => {
      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(0);

      await listDiscrepancies({ entityType: "STUDENT" as any });

      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { entity_type: "STUDENT" },
        })
      );
    });

    it("should filter by status", async () => {
      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(0);

      await listDiscrepancies({ status: DiscrepancyStatus.PENDING });

      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: "PENDING" },
        })
      );
    });

    it("should filter by date range", async () => {
      const startDate = new Date("2024-01-01");
      const endDate = new Date("2024-01-31");

      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(0);

      await listDiscrepancies({ startDate, endDate });

      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            detected_at: {
              gte: startDate,
              lte: endDate,
            },
          },
        })
      );
    });

    it("should filter by reconciliation run ID", async () => {
      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(0);

      await listDiscrepancies({ reconciliationRunId: "run-123" });

      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { reconciliation_run_id: "run-123" },
        })
      );
    });

    it("should apply pagination correctly", async () => {
      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(100);

      const result = await listDiscrepancies({ page: 3, pageSize: 10 });

      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 10,
        })
      );
      expect(result.pagination).toEqual({
        page: 3,
        pageSize: 10,
        total: 100,
        totalPages: 10,
      });
    });

    it("should combine multiple filters", async () => {
      (mockPrisma.financialDiscrepancy.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(0);

      await listDiscrepancies({
        entityType: "INVOICE" as any,
        status: DiscrepancyStatus.UNDER_REVIEW,
        page: 2,
        pageSize: 5,
      });

      expect(mockPrisma.financialDiscrepancy.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            entity_type: "INVOICE",
            status: "UNDER_REVIEW",
          },
          skip: 5,
          take: 5,
        })
      );
    });
  });

  describe("getDiscrepancy", () => {
    it("should return discrepancy by ID with relations", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);

      const result = await getDiscrepancy("discrepancy-1");

      expect(result).toEqual(mockDiscrepancy);
      expect(mockPrisma.financialDiscrepancy.findUnique).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        include: {
          resolved_by: {
            select: { id: true, email: true },
          },
          reconciliation_run: {
            select: {
              id: true,
              run_type: true,
              triggered_by: true,
              started_at: true,
              completed_at: true,
            },
          },
        },
      });
    });

    it("should return null for non-existent discrepancy", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await getDiscrepancy("non-existent");

      expect(result).toBeNull();
    });
  });

  describe("updateDiscrepancy", () => {
    it("should return null for non-existent discrepancy", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(null);

      const result = await updateDiscrepancy("non-existent", {
        status: DiscrepancyStatus.RESOLVED,
      });

      expect(result).toBeNull();
      expect(mockPrisma.financialDiscrepancy.update).not.toHaveBeenCalled();
    });

    it("should update status to RESOLVED and set resolved_at", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        status: "RESOLVED",
        resolved_at: expect.any(Date),
      });

      const result = await updateDiscrepancy("discrepancy-1", {
        status: DiscrepancyStatus.RESOLVED,
      });

      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        data: expect.objectContaining({
          status: "RESOLVED",
          resolved_at: expect.any(Date),
        }),
      });
      expect(result?.status).toBe("RESOLVED");
    });

    it("should update status to ACKNOWLEDGED and set resolved_at", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        status: "ACKNOWLEDGED",
      });

      await updateDiscrepancy("discrepancy-1", {
        status: DiscrepancyStatus.ACKNOWLEDGED,
      });

      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        data: expect.objectContaining({
          status: "ACKNOWLEDGED",
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should update status to FALSE_POSITIVE and set resolved_at", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        status: "FALSE_POSITIVE",
      });

      await updateDiscrepancy("discrepancy-1", {
        status: DiscrepancyStatus.FALSE_POSITIVE,
      });

      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        data: expect.objectContaining({
          status: "FALSE_POSITIVE",
          resolved_at: expect.any(Date),
        }),
      });
    });

    it("should update status to UNDER_REVIEW without resolved_at", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        status: "UNDER_REVIEW",
      });

      await updateDiscrepancy("discrepancy-1", {
        status: DiscrepancyStatus.UNDER_REVIEW,
      });

      const updateCall = (mockPrisma.financialDiscrepancy.update as jest.Mock).mock.calls[0][0];
      expect(updateCall.data.status).toBe("UNDER_REVIEW");
      expect(updateCall.data.resolved_at).toBeUndefined();
    });

    it("should update resolution notes", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        resolution_notes: "Manual fix applied",
      });

      await updateDiscrepancy("discrepancy-1", {
        resolutionNotes: "Manual fix applied",
      });

      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        data: expect.objectContaining({
          resolution_notes: "Manual fix applied",
        }),
      });
    });

    it("should connect resolved_by if account exists", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.account.findUnique as jest.Mock).mockResolvedValue({ id: "account-1" });
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        resolved_by_id: "account-1",
      });

      await updateDiscrepancy("discrepancy-1", {
        status: DiscrepancyStatus.RESOLVED,
        resolvedById: "account-1",
      });

      expect(mockPrisma.account.findUnique).toHaveBeenCalledWith({
        where: { id: "account-1" },
        select: { id: true },
      });
      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        data: expect.objectContaining({
          resolved_by: { connect: { id: "account-1" } },
        }),
      });
    });

    it("should not connect resolved_by if account does not exist", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.account.findUnique as jest.Mock).mockResolvedValue(null);
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue(mockDiscrepancy);

      await updateDiscrepancy("discrepancy-1", {
        resolvedById: "non-existent-account",
      });

      const updateCall = (mockPrisma.financialDiscrepancy.update as jest.Mock).mock.calls[0][0];
      expect(updateCall.data.resolved_by).toBeUndefined();
    });

    it("should handle combined updates", async () => {
      (mockPrisma.financialDiscrepancy.findUnique as jest.Mock).mockResolvedValue(mockDiscrepancy);
      (mockPrisma.account.findUnique as jest.Mock).mockResolvedValue({ id: "account-1" });
      (mockPrisma.financialDiscrepancy.update as jest.Mock).mockResolvedValue({
        ...mockDiscrepancy,
        status: "RESOLVED",
        resolution_notes: "Fixed balance",
        resolved_by_id: "account-1",
      });

      await updateDiscrepancy("discrepancy-1", {
        status: DiscrepancyStatus.RESOLVED,
        resolutionNotes: "Fixed balance",
        resolvedById: "account-1",
      });

      expect(mockPrisma.financialDiscrepancy.update).toHaveBeenCalledWith({
        where: { id: "discrepancy-1" },
        data: expect.objectContaining({
          status: "RESOLVED",
          resolution_notes: "Fixed balance",
          resolved_at: expect.any(Date),
          resolved_by: { connect: { id: "account-1" } },
        }),
      });
    });
  });

  describe("getDiscrepancyStats", () => {
    it("should return aggregated statistics", async () => {
      (mockPrisma.financialDiscrepancy.count as jest.Mock)
        .mockResolvedValueOnce(5) // pending
        .mockResolvedValueOnce(3) // under review
        .mockResolvedValueOnce(2); // resolved today

      (mockPrisma.financialDiscrepancy.groupBy as jest.Mock)
        .mockResolvedValueOnce([
          { entity_type: "STUDENT", _count: { id: 3 } },
          { entity_type: "INVOICE", _count: { id: 5 } },
        ]) // by entity type
        .mockResolvedValueOnce([
          { discrepancy_type: "BALANCE_MISMATCH", _count: { id: 4 } },
          { discrepancy_type: "PRICE_DISCREPANCY", _count: { id: 4 } },
        ]); // by discrepancy type

      const result = await getDiscrepancyStats();

      expect(result).toEqual({
        pending: 5,
        underReview: 3,
        resolvedToday: 2,
        totalUnresolved: 8,
        byEntityType: {
          STUDENT: 3,
          INVOICE: 5,
        },
        byDiscrepancyType: {
          BALANCE_MISMATCH: 4,
          PRICE_DISCREPANCY: 4,
        },
      });
    });

    it("should handle empty statistics", async () => {
      (mockPrisma.financialDiscrepancy.count as jest.Mock)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0);

      (mockPrisma.financialDiscrepancy.groupBy as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await getDiscrepancyStats();

      expect(result).toEqual({
        pending: 0,
        underReview: 0,
        resolvedToday: 0,
        totalUnresolved: 0,
        byEntityType: {},
        byDiscrepancyType: {},
      });
    });

    it("should filter for today's resolved discrepancies", async () => {
      (mockPrisma.financialDiscrepancy.count as jest.Mock)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(5);

      (mockPrisma.financialDiscrepancy.groupBy as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await getDiscrepancyStats();

      // Third count call should be for resolved today
      const resolvedTodayCall = (mockPrisma.financialDiscrepancy.count as jest.Mock).mock.calls[2][0];
      expect(resolvedTodayCall.where.status).toBe("RESOLVED");
      expect(resolvedTodayCall.where.resolved_at).toBeDefined();
      expect(resolvedTodayCall.where.resolved_at.gte).toBeInstanceOf(Date);
    });
  });

  describe("hasUnresolvedDiscrepancies", () => {
    it("should return true when unresolved discrepancies exist", async () => {
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(2);

      const result = await hasUnresolvedDiscrepancies("STUDENT", "student-1");

      expect(result).toBe(true);
      expect(mockPrisma.financialDiscrepancy.count).toHaveBeenCalledWith({
        where: {
          entity_type: "STUDENT",
          entity_id: "student-1",
          status: {
            in: ["PENDING", "UNDER_REVIEW"],
          },
        },
      });
    });

    it("should return false when no unresolved discrepancies", async () => {
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(0);

      const result = await hasUnresolvedDiscrepancies("BENEFACTOR", "benefactor-1");

      expect(result).toBe(false);
    });

    it("should check for different entity types", async () => {
      (mockPrisma.financialDiscrepancy.count as jest.Mock).mockResolvedValue(1);

      await hasUnresolvedDiscrepancies("INVOICE", "invoice-1");

      expect(mockPrisma.financialDiscrepancy.count).toHaveBeenCalledWith({
        where: {
          entity_type: "INVOICE",
          entity_id: "invoice-1",
          status: {
            in: ["PENDING", "UNDER_REVIEW"],
          },
        },
      });

      await hasUnresolvedDiscrepancies("APPOINTMENT", "appointment-1");

      expect(mockPrisma.financialDiscrepancy.count).toHaveBeenCalledWith({
        where: {
          entity_type: "APPOINTMENT",
          entity_id: "appointment-1",
          status: {
            in: ["PENDING", "UNDER_REVIEW"],
          },
        },
      });
    });
  });

  describe("bulkUpdateDiscrepancyStatus", () => {
    it("should update multiple discrepancies", async () => {
      (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mockResolvedValue({ count: 3 });

      const result = await bulkUpdateDiscrepancyStatus(
        ["id-1", "id-2", "id-3"],
        DiscrepancyStatus.RESOLVED
      );

      expect(result).toEqual({ updated: 3 });
      expect(mockPrisma.financialDiscrepancy.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["id-1", "id-2", "id-3"] } },
        data: {
          status: "RESOLVED",
          resolution_notes: undefined,
          resolved_by_id: undefined,
          resolved_at: expect.any(Date),
        },
      });
    });

    it("should include resolution notes and resolved_by", async () => {
      (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mockResolvedValue({ count: 2 });

      await bulkUpdateDiscrepancyStatus(
        ["id-1", "id-2"],
        DiscrepancyStatus.ACKNOWLEDGED,
        "account-1",
        "Bulk acknowledged"
      );

      expect(mockPrisma.financialDiscrepancy.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["id-1", "id-2"] } },
        data: {
          status: "ACKNOWLEDGED",
          resolution_notes: "Bulk acknowledged",
          resolved_by_id: "account-1",
          resolved_at: expect.any(Date),
        },
      });
    });

    it("should set resolved_at for FALSE_POSITIVE status", async () => {
      (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      await bulkUpdateDiscrepancyStatus(["id-1"], DiscrepancyStatus.FALSE_POSITIVE);

      const updateCall = (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mock.calls[0][0];
      expect(updateCall.data.resolved_at).toBeInstanceOf(Date);
    });

    it("should not set resolved_at for PENDING status", async () => {
      (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      await bulkUpdateDiscrepancyStatus(["id-1"], DiscrepancyStatus.PENDING);

      const updateCall = (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mock.calls[0][0];
      expect(updateCall.data.resolved_at).toBeUndefined();
    });

    it("should not set resolved_at for UNDER_REVIEW status", async () => {
      (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      await bulkUpdateDiscrepancyStatus(["id-1"], DiscrepancyStatus.UNDER_REVIEW);

      const updateCall = (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mock.calls[0][0];
      expect(updateCall.data.resolved_at).toBeUndefined();
    });

    it("should handle empty ID array", async () => {
      (mockPrisma.financialDiscrepancy.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      const result = await bulkUpdateDiscrepancyStatus([], DiscrepancyStatus.RESOLVED);

      expect(result).toEqual({ updated: 0 });
    });
  });
});
