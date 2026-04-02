import {
  areIntervalsOverlapping,
  differenceInMinutes,
  format,
  isBefore,
  max,
  min,
  parseISO,
} from "date-fns";
import {
  Availability,
  Benefactor,
  DrivingInstructor,
  Prisma,
  PrismaClient,
  Student,
  TrainingAppointment,
} from "@prisma/client";
import { DefaultArgs } from "@prisma/client/runtime/library";
import { de } from "date-fns/locale";
import { createCreditNoteService } from "@/services/db/fahrschule/paymentService.js";
import {
  syncStudentFinancials,
  syncBenefactorFinancials,
} from "@/services/db/fahrschule/reconciliation/index.js";
import { BadRequestError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { DEFAULT_TAX_RATE } from "@/utils/tax-utils.js";

// Calculate overlap in minutes between two intervals
export function calculateOverlapMinutes(startA: Date, endA: Date, startB: Date, endB: Date) {
  const overlapStart = max([startA, startB]);
  const overlapEnd = min([endA, endB]);
  // date-fns differenceInMinutes is more robust for DST/edge cases
  if (isBefore(overlapEnd, overlapStart)) {
    return 0;
  }
  return differenceInMinutes(overlapEnd, overlapStart);
}

// Refund logic for student or benefactor
export async function refundStudentOrBenefactor(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  studentId: string,
  _refundValue: Prisma.Decimal
) {
  const student = await tx.student.findUnique({
    where: { id: studentId },
    select: { id: true, benefactors: true },
  });
  if (student && !student.benefactors.length) {
    // Sync student financials from first principles
    await syncStudentFinancials(studentId, tx);
  } else if (student && student.benefactors.length) {
    const benefactor = student.benefactors[0];
    // Sync benefactor financials from first principles
    await syncBenefactorFinancials(benefactor.id, tx);
  }
}

// Charge logic for student or benefactor
export async function chargeStudentOrBenefactor(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  studentId: string,
  _chargeValue: Prisma.Decimal
) {
  const student = await tx.student.findUnique({
    where: { id: studentId },
    select: { id: true, benefactors: true },
  });
  if (student && !student.benefactors.length) {
    // Sync student financials from first principles
    await syncStudentFinancials(studentId, tx);
  } else if (student && student.benefactors.length) {
    const benefactor = student.benefactors[0];
    // Sync benefactor financials from first principles
    await syncBenefactorFinancials(benefactor.id, tx);
  }
}

export async function chargeStudentOrBenefactorOnCreate(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  student: Student,
  benefactors: Benefactor[],
  _price: Prisma.Decimal,
  _hours: number
) {
  let payer_student_id = null;
  let payer_benefactor_id = null;

  if (!benefactors.length) {
    payer_student_id = student.id;
    // Sync student financials from first principles
    await syncStudentFinancials(student.id, tx);
  } else {
    payer_benefactor_id = benefactors[0].id;
    const benefactor = benefactors[0];

    // Check credit limit before charging
    if (benefactor.credit_limit !== null && benefactor.credit_limit !== undefined) {
      const currentToPay = Number(benefactor.to_pay) || 0;
      const chargeAmount = Number(_price) || 0;
      const projectedToPay = currentToPay + chargeAmount;
      const creditLimit = Number(benefactor.credit_limit);

      if (projectedToPay > creditLimit) {
        throw new BadRequestError(
          serviceMessages.benefactor.creditLimitExceeded({
            name: benefactor.name,
            limit: `€${creditLimit.toFixed(2)}`,
            current: `€${currentToPay.toFixed(2)}`,
            charge: `€${chargeAmount.toFixed(2)}`,
          })
        );
      }
    }

    // Sync benefactor financials from first principles
    await syncBenefactorFinancials(benefactor.id, tx);
  }

  return { payer_student_id, payer_benefactor_id };
}

/**
 * Return type for refundToOriginalPayer with Gutschrift info
 */
export type RefundResult = {
  success: boolean;
  invoiceId?: string;
  refundAmount: Prisma.Decimal;
  needsGutschrift: boolean;
};

export async function refundToOriginalPayer(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  appointmentId: string,
  refundValue: Prisma.Decimal
): Promise<RefundResult> {
  const appointment = await tx.trainingAppointment.findUnique({
    where: { id: appointmentId },
    select: {
      payer_student_id: true,
      payer_benefactor_id: true,
      student_id: true,
      is_charged: true,
      // Get invoice_id from the credit transaction (not directly on appointment)
      credit_transaction: {
        where: { deleted_at: null },
        select: { invoice_id: true },
        take: 1,
        orderBy: { created_at: "desc" },
      },
    },
  });

  if (!appointment) {
    return { success: false, refundAmount: refundValue, needsGutschrift: false };
  }

  // Get invoice_id from the first credit transaction (if any)
  const invoiceId = appointment.credit_transaction?.[0]?.invoice_id || null;

  // Sync payer's financials from first principles
  if (appointment.payer_benefactor_id) {
    const benefactor = await tx.benefactor.findUnique({
      where: { id: appointment.payer_benefactor_id },
      select: { id: true },
    });
    if (benefactor) {
      await syncBenefactorFinancials(benefactor.id, tx);
    } else {
      // Benefactor deleted, sync student financials
      await syncStudentFinancials(appointment.student_id, tx);
    }
  } else if (appointment.payer_student_id) {
    await syncStudentFinancials(appointment.payer_student_id, tx);
  }

  // Return info about whether Gutschrift is needed
  const needsGutschrift = !!(invoiceId && appointment.is_charged);

  return {
    success: true,
    invoiceId: invoiceId || undefined,
    refundAmount: refundValue,
    needsGutschrift,
  };
}

/**
 * Create Gutschrift (credit note) for cancelled appointment
 * This should be called AFTER the main transaction completes
 */
export async function createAppointmentCreditNote(
  invoiceId: string,
  refundAmount: Prisma.Decimal,
  reason: string
): Promise<void> {
  try {
    await createCreditNoteService(invoiceId, {
      reason,
      line_items: [
        {
          description: `Gutschrift - ${reason}`,
          quantity: 1,
          unit_price: refundAmount.negated(), // Negative amount for credit note
          tax_rate: DEFAULT_TAX_RATE,
        },
      ],
    });
    console.log(`✅ Gutschrift created for invoice ${invoiceId}: ${refundAmount.toString()} EUR`);
  } catch (error) {
    console.error(`❌ Failed to create Gutschrift for invoice ${invoiceId}:`, error);
    throw error;
  }
}

export function isInstructorUnavailable(
  instructor: DrivingInstructor & { availability: Availability[] },
  date: Date
) {
  const slotDay = format(date, "EEEE", { locale: de });
  return instructor.availability.some(e => e.day === slotDay && e.is_available === false);
}

export function findOverlappingAppointment(
  appointments: TrainingAppointment[],
  start: Date,
  end: Date,
  excludeId: string | null = null
) {
  return appointments.find(appointment => {
    // Skip excluded appointment (when updating)
    if (excludeId && appointment.id === excludeId) {
      return false;
    }
    // Skip cancelled appointments - they should not block new bookings
    if (appointment.status === "CANCELLED") {
      return false;
    }
    const appointmentStart = parseISO(appointment.start.toISOString());
    const appointmentEnd = parseISO(appointment.end.toISOString());
    return areIntervalsOverlapping(
      { start, end },
      { start: appointmentStart, end: appointmentEnd },
      { inclusive: false }
    );
  });
}
