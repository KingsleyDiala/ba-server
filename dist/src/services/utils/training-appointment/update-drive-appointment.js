import { differenceInMinutes, isBefore, max, min } from "date-fns";
import { Prisma } from "@prisma/client";
// Calculate overlap in minutes between two intervals
export function calculateOverlapMinutes(startA, endA, startB, endB) {
    const overlapStart = max([startA, startB]);
    const overlapEnd = min([endA, endB]);
    // date-fns differenceInMinutes is more robust for DST/edge cases
    if (isBefore(overlapEnd, overlapStart))
        return 0;
    return differenceInMinutes(overlapEnd, overlapStart);
}
// Refund logic for student or benefactor
export async function refundStudentOrBenefactor(tx, studentId, refundValue) {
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
    }
    else if (student && student.benefactors.length) {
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
export async function chargeStudentOrBenefactor(tx, studentId, chargeValue) {
    const student = await tx.student.findUnique({
        where: { id: studentId },
        select: { balance: true, benefactors: true },
    });
    let toPayIncrement = new Prisma.Decimal(0.0);
    if (student && !student.benefactors.length) {
        const balance = new Prisma.Decimal(student.balance);
        const newBalance = balance.minus(chargeValue);
        toPayIncrement = newBalance.isNegative()
            ? newBalance.abs()
            : new Prisma.Decimal(0.0);
        await tx.student.update({
            where: { id: studentId },
            data: {
                balance: { decrement: chargeValue },
                to_pay: { increment: toPayIncrement },
            },
        });
    }
    else if (student && student.benefactors.length) {
        const benefactor = student.benefactors[0];
        const balance = new Prisma.Decimal(benefactor.balance);
        const newBalance = balance.minus(chargeValue);
        toPayIncrement = newBalance.isNegative()
            ? newBalance.abs()
            : new Prisma.Decimal(0.0);
        await tx.benefactor.update({
            where: { id: benefactor.id },
            data: {
                balance: { decrement: chargeValue },
                to_pay: { increment: toPayIncrement },
            },
        });
    }
}
//# sourceMappingURL=update-drive-appointment.js.map