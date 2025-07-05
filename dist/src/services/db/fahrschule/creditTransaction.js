import { Decimal } from "@prisma/client/runtime/library";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { PaymentType } from "@prisma/client";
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
    if (!data.amount || new Decimal(data.amount).equals(0)) {
        throw new BadRequestError("Amount must be non-zero.");
    }
    if (!["TOP_UP", "DEDUCTION", "ADJUSTMENT"].includes(data.type)) {
        throw new BadRequestError("Invalid transaction type.");
    }
    // Prepare transaction data
    const transactionData = {
        amount: new Decimal(data.amount),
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
    // Calculate updates based on transaction type
    const amount = new Decimal(data.amount);
    const isTopUp = data.type === "TOP_UP";
    const isDeduction = data.type === "DEDUCTION";
    // Fetch current student balance
    const student = await prisma.student.findUnique({
        where: { id: data.student_id },
        select: { balance: true },
    });
    // Calculate new balance after transaction
    let newBalance = new Decimal(student.balance);
    if (isTopUp) {
        newBalance = newBalance.plus(amount);
    }
    else if (isDeduction) {
        newBalance = newBalance.minus(amount);
    }
    const studentUpdate = {
        total: {
            increment: isTopUp
                ? amount
                : isDeduction
                    ? amount.negated()
                    : new Decimal(0),
        },
        balance: {
            increment: isTopUp
                ? amount
                : isDeduction
                    ? amount.negated()
                    : new Decimal(0),
        },
        to_pay: {
            set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
        },
    };
    // Create transaction and update student atomically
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
            data: studentUpdate,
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
    if (data.payment_method_id)
        await validatePaymentMethod(data.payment_method_id);
    // Validate amount if provided
    if (data.amount !== undefined && new Decimal(data.amount).equals(0)) {
        throw new BadRequestError("Amount must be non-zero.");
    }
    // Calculate balance adjustment
    const current = await prisma.creditTransaction.findUnique({ where: { id } });
    const amountDifference = data.amount !== undefined && current?.amount !== undefined
        ? new Decimal(data.amount).minus(current.amount)
        : new Decimal(0);
    // Prepare transaction update data, only including provided fields
    const transactionUpdateData = {};
    if (data.amount !== undefined)
        transactionUpdateData.amount = new Decimal(data.amount);
    if (data.description !== undefined)
        transactionUpdateData.description = data.description;
    if (data.date !== undefined)
        transactionUpdateData.date = data.date;
    if (data.payment_method_id !== undefined) {
        transactionUpdateData.payment_method = data.payment_method_id
            ? { connect: { id: data.payment_method_id } }
            : { disconnect: true };
    }
    // Prepare invoice update data, only including provided fields
    const invoiceUpdateData = {};
    if (data.date !== undefined) {
        invoiceUpdateData.due_date = data.date;
        invoiceUpdateData.issue_date = data.date;
    }
    if (data.description !== undefined)
        invoiceUpdateData.note = data.description;
    // Prepare student update based on amount difference and transaction type
    const studentUpdate = {};
    if (!amountDifference.equals(0) && current) {
        const isTopUp = current.type === "TOP_UP";
        const isDeduction = current.type === "DEDUCTION";
        studentUpdate.total = {
            increment: isTopUp
                ? amountDifference
                : isDeduction
                    ? amountDifference.negated()
                    : new Decimal(0),
        };
        studentUpdate.to_pay = {
            increment: isDeduction ? amountDifference : new Decimal(0),
        };
        studentUpdate.balance = {
            increment: isTopUp
                ? amountDifference
                : isDeduction
                    ? amountDifference.negated()
                    : new Decimal(0),
        };
    }
    // Update transaction, invoice, and student atomically
    const [updatedTransaction] = await prisma.$transaction([
        prisma.creditTransaction.update({
            where: { id },
            data: {
                ...transactionUpdateData,
                invoice: Object.keys(invoiceUpdateData).length
                    ? { update: invoiceUpdateData }
                    : undefined,
            },
            include: {
                student: true,
                payment_method: true,
                invoice: true,
            },
        }),
        ...(Object.keys(studentUpdate).length
            ? [
                prisma.student.update({
                    where: { id: current.student_id },
                    data: studentUpdate,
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
            const isTopUp = transaction.type === "TOP_UP";
            const isDeduction = transaction.type === "DEDUCTION";
            await tx.student.update({
                where: { id: transaction.student_id },
                data: {
                    total: {
                        decrement: isTopUp
                            ? transaction.amount
                            : isDeduction
                                ? transaction.amount.negated()
                                : new Decimal(0),
                    },
                    to_pay: {
                        decrement: isDeduction ? transaction.amount : new Decimal(0),
                    },
                    balance: {
                        decrement: isTopUp
                            ? transaction.amount
                            : isDeduction
                                ? transaction.amount.negated()
                                : new Decimal(0),
                    },
                },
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