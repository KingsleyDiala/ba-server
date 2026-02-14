/**
 * Discrepancy Service
 *
 * Manages financial discrepancy records - creation, listing, resolution.
 */

import prisma from "@/prismaClient.js";
import type { FinancialDiscrepancy, Prisma } from "@prisma/client";
import {
  type DiscrepancyFilterOptions,
  type UpdateDiscrepancyInput,
  DiscrepancyStatus,
} from "./types.js";

/**
 * List discrepancies with filtering and pagination.
 */
export async function listDiscrepancies(options: DiscrepancyFilterOptions = {}): Promise<{
  data: FinancialDiscrepancy[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}> {
  const {
    entityType,
    status,
    startDate,
    endDate,
    reconciliationRunId,
    page = 1,
    pageSize = 20,
  } = options;

  const where: Prisma.FinancialDiscrepancyWhereInput = {
    ...(entityType && { entity_type: entityType }),
    ...(status && { status }),
    ...(reconciliationRunId && { reconciliation_run_id: reconciliationRunId }),
    ...(startDate || endDate
      ? {
          detected_at: {
            ...(startDate && { gte: startDate }),
            ...(endDate && { lte: endDate }),
          },
        }
      : {}),
  };

  const [data, total] = await Promise.all([
    prisma.financialDiscrepancy.findMany({
      where,
      orderBy: { detected_at: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        resolved_by: {
          select: {
            id: true,
            email: true,
          },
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
    }),
    prisma.financialDiscrepancy.count({ where }),
  ]);

  return {
    data,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

/**
 * Get a single discrepancy by ID.
 */
export async function getDiscrepancy(id: string): Promise<FinancialDiscrepancy | null> {
  return prisma.financialDiscrepancy.findUnique({
    where: { id },
    include: {
      resolved_by: {
        select: {
          id: true,
          email: true,
        },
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
}

/**
 * Update a discrepancy (resolve, acknowledge, mark false positive).
 */
export async function updateDiscrepancy(
  id: string,
  input: UpdateDiscrepancyInput
): Promise<FinancialDiscrepancy | null> {
  const { status, resolutionNotes, resolvedById } = input;

  // First check if the discrepancy exists
  const existingDiscrepancy = await prisma.financialDiscrepancy.findUnique({
    where: { id },
  });

  if (!existingDiscrepancy) {
    return null;
  }

  const updateData: Prisma.FinancialDiscrepancyUpdateInput = {};

  if (status) {
    updateData.status = status;

    // If resolving, set resolved timestamp
    if (
      status === DiscrepancyStatus.RESOLVED ||
      status === DiscrepancyStatus.ACKNOWLEDGED ||
      status === DiscrepancyStatus.FALSE_POSITIVE
    ) {
      updateData.resolved_at = new Date();
    }
  }

  if (resolutionNotes !== undefined) {
    updateData.resolution_notes = resolutionNotes;
  }

  // Only connect resolved_by if the account exists
  if (resolvedById) {
    const accountExists = await prisma.account.findUnique({
      where: { id: resolvedById },
      select: { id: true },
    });

    if (accountExists) {
      updateData.resolved_by = { connect: { id: resolvedById } };
    }
  }

  return prisma.financialDiscrepancy.update({
    where: { id },
    data: updateData,
  });
}

/**
 * Get discrepancy statistics for dashboard.
 */
export async function getDiscrepancyStats(): Promise<{
  pending: number;
  underReview: number;
  resolvedToday: number;
  totalUnresolved: number;
  byEntityType: Record<string, number>;
  byDiscrepancyType: Record<string, number>;
}> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [pending, underReview, resolvedToday, byEntityType, byDiscrepancyType] = await Promise.all([
    // Pending count
    prisma.financialDiscrepancy.count({
      where: { status: DiscrepancyStatus.PENDING },
    }),

    // Under review count
    prisma.financialDiscrepancy.count({
      where: { status: DiscrepancyStatus.UNDER_REVIEW },
    }),

    // Resolved today count
    prisma.financialDiscrepancy.count({
      where: {
        status: DiscrepancyStatus.RESOLVED,
        resolved_at: { gte: today },
      },
    }),

    // Group by entity type
    prisma.financialDiscrepancy.groupBy({
      by: ["entity_type"],
      where: {
        status: {
          in: [DiscrepancyStatus.PENDING, DiscrepancyStatus.UNDER_REVIEW],
        },
      },
      _count: { id: true },
    }),

    // Group by discrepancy type
    prisma.financialDiscrepancy.groupBy({
      by: ["discrepancy_type"],
      where: {
        status: {
          in: [DiscrepancyStatus.PENDING, DiscrepancyStatus.UNDER_REVIEW],
        },
      },
      _count: { id: true },
    }),
  ]);

  // Convert grouped results to objects
  const entityTypeMap: Record<string, number> = {};
  for (const item of byEntityType) {
    entityTypeMap[item.entity_type] = item._count.id;
  }

  const discrepancyTypeMap: Record<string, number> = {};
  for (const item of byDiscrepancyType) {
    discrepancyTypeMap[item.discrepancy_type] = item._count.id;
  }

  return {
    pending,
    underReview,
    resolvedToday,
    totalUnresolved: pending + underReview,
    byEntityType: entityTypeMap,
    byDiscrepancyType: discrepancyTypeMap,
  };
}

/**
 * Check if an entity has unresolved discrepancies.
 */
export async function hasUnresolvedDiscrepancies(
  entityType: "STUDENT" | "BENEFACTOR" | "INVOICE" | "APPOINTMENT",
  entityId: string
): Promise<boolean> {
  const count = await prisma.financialDiscrepancy.count({
    where: {
      entity_type: entityType,
      entity_id: entityId,
      status: {
        in: [DiscrepancyStatus.PENDING, DiscrepancyStatus.UNDER_REVIEW],
      },
    },
  });

  return count > 0;
}

/**
 * Bulk update discrepancy status (for batch operations).
 */
export async function bulkUpdateDiscrepancyStatus(
  ids: string[],
  status: DiscrepancyStatus,
  resolvedById?: string,
  resolutionNotes?: string
): Promise<{ updated: number }> {
  const result = await prisma.financialDiscrepancy.updateMany({
    where: { id: { in: ids } },
    data: {
      status,
      resolution_notes: resolutionNotes,
      resolved_by_id: resolvedById,
      resolved_at:
        status === DiscrepancyStatus.RESOLVED ||
        status === DiscrepancyStatus.ACKNOWLEDGED ||
        status === DiscrepancyStatus.FALSE_POSITIVE
          ? new Date()
          : undefined,
    },
  });

  return { updated: result.count };
}
