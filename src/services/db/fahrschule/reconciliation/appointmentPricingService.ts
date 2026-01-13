/**
 * Appointment Pricing Verification Service
 *
 * Verifies that appointment prices are consistent with price list entries.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "@/prismaClient.js";
import {
  type PrismaTransaction,
  type DiscrepancyCheckResult,
  DiscrepancyEntityType,
  DiscrepancyType,
  DiscrepancyStatus,
} from "./types.js";

/**
 * Appointment data for pricing verification
 */
interface AppointmentPricingData {
  id: string;
  price: Decimal | null;
  units: number | null;
  product_id: string | null;
  class_id: string;
  start: Date;
  end: Date;
  product: {
    id: string;
    name: string;
    price_list_items: Array<{
      main_class_price: number;
      class_id: string;
    }>;
  } | null;
  class: {
    id: string;
    name: string;
  };
  student: {
    id: string;
    first_name: string;
    last_name: string;
  };
  instructor: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
}

/**
 * Verify appointment pricing against price list.
 *
 * @param appointment - Appointment with product relation
 * @param runId - Optional reconciliation run ID
 * @param tx - Optional transaction
 * @returns Result indicating if discrepancy found
 */
export async function verifyAppointmentPricing(
  appointment: AppointmentPricingData,
  runId?: string,
  tx?: PrismaTransaction
): Promise<DiscrepancyCheckResult> {
  const db = tx || prisma;
  const { id, price, product, class_id, start, end, student, instructor } = appointment;
  const appointmentClass = appointment.class;

  // If no price set or no product, we can't verify
  if (price === null || !product) {
    return { hasDiscrepancy: false };
  }

  // Find the expected price from price list items for this class
  const priceListItem = product.price_list_items.find(item => item.class_id === class_id);

  if (!priceListItem) {
    // No price list entry found for this class - can't verify
    return { hasDiscrepancy: false };
  }

  const expectedPrice = new Decimal(priceListItem.main_class_price);
  const actualPrice = new Decimal(price);
  const difference = actualPrice.minus(expectedPrice).abs();

  // Allow small tolerance (0.01)
  if (difference.lessThanOrEqualTo(new Decimal("0.009"))) {
    return { hasDiscrepancy: false };
  }

  // Discrepancy detected - upsert to prevent duplicates
  // Check for existing PENDING discrepancy
  const existingDiscrepancy = await db.financialDiscrepancy.findFirst({
    where: {
      entity_type: DiscrepancyEntityType.APPOINTMENT,
      entity_id: id,
      discrepancy_type: DiscrepancyType.APPOINTMENT_PRICE_ERROR,
      status: DiscrepancyStatus.PENDING,
    },
  });

  let discrepancyId: string;

  if (existingDiscrepancy) {
    // Update existing discrepancy
    await db.financialDiscrepancy.update({
      where: { id: existingDiscrepancy.id },
      data: {
        stored_value: actualPrice,
        calculated_value: expectedPrice,
        difference,
        description: `Appointment price mismatch: stored ${actualPrice.toFixed(2)}, expected ${expectedPrice.toFixed(2)} based on price list`,
        context_data: {
          productId: product.id,
          productName: product.name,
          classId: class_id,
          className: appointmentClass.name,
          appointmentUnits: appointment.units,
          expectedFromPriceList: expectedPrice.toString(),
          studentName: `${student.first_name} ${student.last_name}`,
          instructorName: instructor ? `${instructor.first_name} ${instructor.last_name}` : null,
          appointmentStart: start.toISOString(),
          appointmentEnd: end.toISOString(),
        },
        detected_at: new Date(),
        reconciliation_run_id: runId,
      },
    });
    discrepancyId = existingDiscrepancy.id;
  } else {
    // Create new discrepancy
    const discrepancy = await db.financialDiscrepancy.create({
      data: {
        entity_type: DiscrepancyEntityType.APPOINTMENT,
        entity_id: id,
        discrepancy_type: DiscrepancyType.APPOINTMENT_PRICE_ERROR,
        stored_value: actualPrice,
        calculated_value: expectedPrice,
        difference,
        description: `Appointment price mismatch: stored ${actualPrice.toFixed(2)}, expected ${expectedPrice.toFixed(2)} based on price list`,
        context_data: {
          productId: product.id,
          productName: product.name,
          classId: class_id,
          className: appointmentClass.name,
          appointmentUnits: appointment.units,
          expectedFromPriceList: expectedPrice.toString(),
          studentName: `${student.first_name} ${student.last_name}`,
          instructorName: instructor ? `${instructor.first_name} ${instructor.last_name}` : null,
          appointmentStart: start.toISOString(),
          appointmentEnd: end.toISOString(),
        },
        status: DiscrepancyStatus.PENDING,
        reconciliation_run_id: runId,
      },
    });
    discrepancyId = discrepancy.id;
  }

  return {
    hasDiscrepancy: true,
    discrepancyId,
  };
}

/**
 * Batch verify appointments for pricing consistency.
 */
export async function verifyAllAppointmentPricing(runId?: string): Promise<{
  total: number;
  verified: number;
  discrepanciesFound: number;
}> {
  // Get all charged appointments with products
  const appointments = await prisma.trainingAppointment.findMany({
    where: {
      deleted_at: null,
      is_charged: true,
      product_id: { not: null },
    },
    select: {
      id: true,
      price: true,
      units: true,
      product_id: true,
      class_id: true,
      start: true,
      end: true,
      product: {
        select: {
          id: true,
          name: true,
          price_list_items: {
            select: {
              main_class_price: true,
              class_id: true,
            },
          },
        },
      },
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
    },
  });

  let verified = 0;
  let discrepanciesFound = 0;

  for (const appointment of appointments) {
    const result = await verifyAppointmentPricing(appointment as AppointmentPricingData, runId);

    if (result.hasDiscrepancy) {
      discrepanciesFound++;
    } else {
      verified++;
    }
  }

  return {
    total: appointments.length,
    verified,
    discrepanciesFound,
  };
}

/**
 * Verify pricing for a single appointment by ID.
 */
export async function verifyAppointmentPricingById(
  appointmentId: string,
  runId?: string
): Promise<DiscrepancyCheckResult> {
  const appointment = await prisma.trainingAppointment.findUnique({
    where: { id: appointmentId },
    select: {
      id: true,
      price: true,
      units: true,
      product_id: true,
      class_id: true,
      start: true,
      end: true,
      product: {
        select: {
          id: true,
          name: true,
          price_list_items: {
            select: {
              main_class_price: true,
              class_id: true,
            },
          },
        },
      },
      class: {
        select: {
          id: true,
          name: true,
        },
      },
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
      instructor: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
        },
      },
    },
  });

  if (!appointment) {
    return { hasDiscrepancy: false };
  }

  return verifyAppointmentPricing(appointment as AppointmentPricingData, runId);
}
