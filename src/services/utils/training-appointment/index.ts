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
  refundValue: Prisma.Decimal
) {
  const student = await tx.student.findUnique({
    where: { id: studentId },
    select: { balance: true, benefactors: true },
  });
  if (student && !student.benefactors.length) {
    await tx.student.update({
      where: { id: studentId },
      data: {
        balance: { increment: refundValue },
        to_pay: { decrement: refundValue },
      },
    });
  } else if (student && student.benefactors.length) {
    const benefactor = student.benefactors[0];
    await tx.benefactor.update({
      where: { id: benefactor.id },
      data: {
        balance: { increment: refundValue },
        to_pay: { decrement: refundValue },
      },
    });
  }
}

// Charge logic for student or benefactor
export async function chargeStudentOrBenefactor(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  studentId: string,
  chargeValue: Prisma.Decimal
) {
  const student = await tx.student.findUnique({
    where: { id: studentId },
    select: { balance: true, benefactors: true },
  });
  let toPayIncrement = new Prisma.Decimal(0.0);
  if (student && !student.benefactors.length) {
    const balance = new Prisma.Decimal(student.balance);
    const newBalance = balance.minus(chargeValue);
    toPayIncrement = newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0.0);

    await tx.student.update({
      where: { id: studentId },
      data: {
        balance: { decrement: chargeValue },
        to_pay: toPayIncrement,
      },
    });
  } else if (student && student.benefactors.length) {
    const benefactor = student.benefactors[0];
    const balance = new Prisma.Decimal(benefactor.balance);
    const newBalance = balance.minus(chargeValue);
    toPayIncrement = newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0.0);

    await tx.benefactor.update({
      where: { id: benefactor.id },
      data: {
        balance: { decrement: chargeValue },
        to_pay: toPayIncrement,
      },
    });
  }
}

export async function chargeStudentOrBenefactorOnCreate(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  student: Student,
  benefactors: Benefactor[],
  price: Prisma.Decimal,
  hours: number
) {
  let payer_student_id = null;
  let payer_benefactor_id = null;
  let toPayIncrement = new Prisma.Decimal(0.0);
  const priceValue = new Prisma.Decimal(price).mul(hours);

  if (!benefactors.length) {
    payer_student_id = student.id;
    const balance = new Prisma.Decimal(student.balance);
    const newBalance = balance.minus(priceValue);
    toPayIncrement = newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0.0);

    await tx.student.update({
      where: { id: student.id },
      data: {
        balance: { decrement: priceValue },
        to_pay: toPayIncrement,
      },
    });
  } else {
    payer_benefactor_id = benefactors[0].id;
    const benefactor = benefactors[0];
    const balance = new Prisma.Decimal(benefactor.balance);
    const newBalance = balance.minus(priceValue);
    toPayIncrement = newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0.0);

    await tx.benefactor.update({
      where: { id: benefactor.id },
      data: {
        balance: { decrement: priceValue },
        to_pay: toPayIncrement,
      },
    });
  }

  return { payer_student_id, payer_benefactor_id };
}

export async function refundToOriginalPayer(
  tx: Omit<
    PrismaClient<Prisma.PrismaClientOptions, never, DefaultArgs>,
    "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
  >,
  appointmentId: string,
  refundValue: Prisma.Decimal
) {
  const appointment = await tx.trainingAppointment.findUnique({
    where: { id: appointmentId },
    select: {
      payer_student_id: true,
      payer_benefactor_id: true,
      student_id: true,
    },
  });

  if (appointment.payer_benefactor_id) {
    const benefactor = await tx.benefactor.findUnique({
      where: { id: appointment.payer_benefactor_id },
      select: { id: true, balance: true },
    });
    if (benefactor) {
      const newBalance = new Prisma.Decimal(benefactor.balance).plus(refundValue);
      await tx.benefactor.update({
        where: { id: benefactor.id },
        data: {
          balance: newBalance,
          to_pay: newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0),
        },
      });
    } else {
      // Benefactor deleted, refund to student
      const student = await tx.student.findUnique({
        where: { id: appointment.student_id },
        select: { id: true, balance: true },
      });
      if (student) {
        const newBalance = new Prisma.Decimal(student.balance).plus(refundValue);
        await tx.student.update({
          where: { id: student.id },
          data: {
            balance: newBalance,
            to_pay: newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0),
          },
        });
      }
    }
  } else if (appointment.payer_student_id) {
    const student = await tx.student.findUnique({
      where: { id: appointment.payer_student_id },
      select: { id: true, balance: true },
    });
    if (student) {
      const newBalance = new Prisma.Decimal(student.balance).plus(refundValue);
      await tx.student.update({
        where: { id: student.id },
        data: {
          balance: newBalance,
          to_pay: newBalance.isNegative() ? newBalance.abs() : new Prisma.Decimal(0),
        },
      });
    }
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
