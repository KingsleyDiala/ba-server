import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { CreditTransactionType, PaymentType } from "@prisma/client";
import { validateStudents } from "./students.js";
import { validateInvoice } from "./invoices.js";
import { validateTrainingAppointmentExist } from "./trainingAppointment.js";
// Get all credit transactions
async function getAllCreditTransactionsService() {
    const records = await prisma.creditTransaction.findMany({
        where: { deleted_at: null },
        include: {
            student: true,
            appointment: { include: { class: true, instructor: true } },
            payment_method: true,
            invoice: true,
        },
        orderBy: { created_at: "desc" },
    });
    return records;
}
// Get single credit transaction
async function getCreditTransactionService(id) {
    const record = await prisma.creditTransaction.findUnique({
        where: { id, deleted_at: null },
        include: {
            student: true,
            appointment: { include: { class: true, instructor: true } },
            payment_method: true,
            invoice: true,
        },
    });
    if (!record)
        throw new NotFoundError("Credit transaction not found");
    return record;
}
// Create new credit transaction
async function createCreditTransactionService(data) {
    // Validate student
    await validateStudents(data.student_id);
    // Validate optional relations
    if (data.appointment_id)
        await validateTrainingAppointmentExist(data.appointment_id);
    if (data.payment_method_id)
        await validatePaymentMethod(data.payment_method_id);
    if (data.invoice_id)
        await validateInvoice(data.invoice_id);
    // Validate amount and type
    if (!data.amount || data.amount === 0) {
        throw new BadRequestError("Amount must be non-zero.");
    }
    if (!["TOP_UP", "DEDUCTION", "ADJUSTMENT"].includes(data.type)) {
        throw new BadRequestError("Invalid transaction type.");
    }
    // Prepare transaction data
    const transactionData = {
        amount: data.amount,
        type: data.type,
        description: data.description,
        student: { connect: { id: data.student_id } },
        ...(data.appointment_id && {
            appointment: { connect: { id: data.appointment_id } },
        }),
        ...(data.payment_method_id && {
            payment_method: { connect: { id: data.payment_method_id } },
        }),
        date: data.date,
        invoice: {
            create: {
                due_date: data.date,
                issue_date: data.date,
                status: "PAID",
                payment_type: PaymentType.CREDIT,
                student: { connect: { id: data.student_id } },
                note: data.description,
            },
        },
    };
    // Create transaction and update student balance atomically
    const [transaction] = await prisma.$transaction([
        prisma.creditTransaction.create({
            data: transactionData,
            include: {
                student: true,
                appointment: true,
                payment_method: true,
                invoice: true,
            },
        }),
        prisma.student.update({
            where: { id: data.student_id },
            data: { balance: { increment: data.amount } },
        }),
    ]);
    return transaction;
}
// Update credit transaction
async function updateCreditTransactionService(id, data) {
    // Check if transaction exists
    const exists = await checkCreditTransactionExist(id);
    if (!exists)
        throw new NotFoundError(`Credit transaction with ID ${id} not found`);
    // Validate optional relations
    if (data.appointment_id)
        await validateTrainingAppointmentExist(data.appointment_id);
    if (data.payment_method_id)
        await validatePaymentMethod(data.payment_method_id);
    if (data.invoice_id)
        await validateInvoice(data.invoice_id);
    // Validate amount and type if provided
    if (data.amount !== undefined && data.amount === 0) {
        throw new BadRequestError("Amount must be non-zero.");
    }
    if (data.type && !Object.values(CreditTransactionType).includes(data.type)) {
        throw new BadRequestError("Invalid transaction type.");
    }
    // Calculate balance adjustment
    const current = await prisma.creditTransaction.findUnique({ where: { id } });
    const amountDifference = typeof data.amount === "number" && typeof current?.amount === "number"
        ? data.amount - current.amount
        : 0;
    // Update transaction and student balance atomically
    const [updatedTransaction] = await prisma.$transaction([
        prisma.creditTransaction.update({
            where: { id },
            data: {
                amount: data.amount,
                type: data.type,
                description: data.description,
                appointment: data.appointment_id
                    ? { connect: { id: data.appointment_id } }
                    : undefined,
                payment_method: data.payment_method_id
                    ? { connect: { id: data.payment_method_id } }
                    : undefined,
                invoice: data.invoice_id
                    ? { connect: { id: data.invoice_id } }
                    : undefined,
            },
            include: {
                student: true,
                appointment: true,
                payment_method: true,
                invoice: true,
            },
        }),
        ...(amountDifference !== 0
            ? [
                prisma.student.update({
                    where: { id: current.student_id },
                    data: { balance: { increment: amountDifference } },
                }),
            ]
            : []),
    ]);
    return updatedTransaction;
}
// Delete credit transactions
async function deleteCreditTransactionsService(ids) {
    if (!ids?.length)
        throw new BadRequestError("Invalid or missing transaction IDs.");
    // Validate all IDs
    for (const id of ids) {
        const exists = await checkCreditTransactionExist(id);
        if (!exists)
            throw new NotFoundError(`Credit transaction with ID ${id} not found`);
    }
    // Delete transactions and adjust student balances atomically
    await prisma.$transaction(async (tx) => {
        for (const id of ids) {
            const transaction = await tx.creditTransaction.findUnique({
                where: { id },
            });
            await tx.creditTransaction.delete({ where: { id } });
            await tx.student.update({
                where: { id: transaction.student_id },
                data: { balance: { decrement: transaction.amount } },
            });
        }
    });
    return true;
}
// Check if credit transaction exists
async function checkCreditTransactionExist(id) {
    const record = await prisma.creditTransaction.findUnique({
        where: { id, deleted_at: null },
    });
    return !!record;
}
async function validateCreditTransaction(ids) {
    if (!ids)
        throw new BadRequestError("Provide a transaction id.");
    if (Array.isArray(ids)) {
        const records = await prisma.creditTransaction.findMany({
            where: {
                id: { in: ids },
                deleted_at: null,
            },
            select: { id: true },
        });
        // Check that all ids are valid
        if (records.length < ids.length) {
            // Extract missing ids
            const transaction = records.map((x) => x.id);
            const invalidIds = ids.filter((id) => !transaction.includes(id));
            if (invalidIds.length > 0) {
                throw new NotFoundError(`Invalid credit transaction ids: ${invalidIds.join(", ")}`);
            }
        }
    }
    else {
        const record = await prisma.creditTransaction.findUnique({
            where: { id: ids },
        });
        if (!record)
            throw new NotFoundError(`Invalid credit transaction id: ${ids}`);
    }
}
// Validate payment method
async function validatePaymentMethod(id) {
    const record = await prisma.studentPaymentMethod.findUnique({
        where: { id, deleted_at: null },
    });
    if (!record)
        throw new NotFoundError(`Payment method with ID ${id} not found`);
}
export { getAllCreditTransactionsService, getCreditTransactionService, createCreditTransactionService, updateCreditTransactionService, deleteCreditTransactionsService, checkCreditTransactionExist, validateCreditTransaction, };
//# sourceMappingURL=creditTransaction.js.map