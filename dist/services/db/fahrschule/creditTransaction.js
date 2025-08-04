import { Decimal } from "@prisma/client/runtime/library";
import { BadRequestError, NotFoundError } from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { PaymentType } from "@prisma/client";
import { getInvoicePDFService } from "./invoiceServcie.js";
import { uploadFileService, updateFileService, deleteFileService, } from "./files-service.js";
import dotenv from "dotenv";
import { env } from "../../../config/env.js";
// Centralized include object for credit transaction queries
const creditTransactionInclude = {
    student: true,
    benefactor: true,
    appointment: { include: { class: true, instructor: true } },
    payment_method: true,
    invoice: true,
};
dotenv.config();
import { validateStudents } from "./students.js";
import { validateInvoice } from "./invoiceServcie.js";
import { validateTrainingAppointmentExist } from "./trainingAppointment.js";
// Get all credit transactions
async function getAllCreditTransactionsService() {
    const records = await prisma.creditTransaction.findMany({
        where: { deleted_at: null },
        include: creditTransactionInclude,
        orderBy: { created_at: "desc" },
    });
    return records;
}
// Get single credit transaction
async function getCreditTransactionService(id) {
    const record = await prisma.creditTransaction.findUnique({
        where: { id, deleted_at: null },
        include: creditTransactionInclude,
    });
    if (!record)
        throw new NotFoundError("Credit transaction not found");
    return record;
}
// Create new credit transaction
async function createCreditTransactionService(data) {
    // Validate that exactly one of student_id or benefactor_id is present
    if (!data.student_id && !data.benefactor_id) {
        throw new BadRequestError("Either student_id or benefactor_id must be provided.");
    }
    if (data.student_id && data.benefactor_id) {
        throw new BadRequestError("Only one of student_id or benefactor_id should be provided.");
    }
    if (data.student_id)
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
        ...(data.student_id && { student: { connect: { id: data.student_id } } }),
        ...(data.benefactor_id && {
            benefactor: { connect: { id: data.benefactor_id } },
        }),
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
                ...(data.student_id && {
                    student: { connect: { id: data.student_id } },
                }),
                ...(data.benefactor_id && {
                    benefactor: { connect: { id: data.benefactor_id } },
                }),
                note: data.description,
            },
        },
    };
    // Calculate updates based on transaction type
    const amount = new Decimal(data.amount);
    const isTopUp = data.type === "TOP_UP";
    const isDeduction = data.type === "DEDUCTION";
    let balanceUpdate = {};
    let entityUpdate = {};
    let entityWhere = {};
    let entityType;
    if (data.student_id) {
        // Fetch current student balance
        const student = await prisma.student.findUnique({
            where: { id: data.student_id },
            select: { balance: true },
        });
        let newBalance = new Decimal(student.balance);
        if (isTopUp) {
            newBalance = newBalance.plus(amount);
        }
        else if (isDeduction) {
            newBalance = newBalance.minus(amount);
        }
        balanceUpdate = {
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
        entityUpdate = balanceUpdate;
        entityWhere = { id: data.student_id };
        entityType = "student";
    }
    else if (data.benefactor_id) {
        // Fetch current benefactor balance
        const benefactor = await prisma.benefactor.findUnique({
            where: { id: data.benefactor_id },
            select: { balance: true },
        });
        let newBalance = new Decimal(benefactor.balance);
        if (isTopUp) {
            newBalance = newBalance.plus(amount);
        }
        else if (isDeduction) {
            newBalance = newBalance.minus(amount);
        }
        balanceUpdate = {
            balance: {
                increment: isTopUp
                    ? amount
                    : isDeduction
                        ? amount.negated()
                        : new Decimal(0),
            },
            total: {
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
        entityUpdate = balanceUpdate;
        entityWhere = { id: data.benefactor_id };
        entityType = "benefactor";
    }
    // Create transaction and update entity atomically
    const [transaction] = await prisma.$transaction([
        prisma.creditTransaction.create({
            data: transactionData,
            include: creditTransactionInclude,
        }),
        entityType === "student"
            ? prisma.student.update({ where: entityWhere, data: entityUpdate })
            : prisma.benefactor.update({ where: entityWhere, data: entityUpdate }),
    ]);
    // Generate PDF and upload to S3, then save file metadata and connect to invoice
    if (transaction.invoice?.id) {
        const pdfBuffer = await getInvoicePDFService(transaction.invoice.id);
        const fileName = `Rechnung-${transaction.invoice.id}.pdf`;
        const file = {
            name: fileName,
            data: pdfBuffer,
            mimetype: "application/pdf",
            size: pdfBuffer.length,
        };
        const { fileRecord } = await uploadFileService({
            file,
            bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
        });
        // Connect file to invoice
        await prisma.trainingInvoice.update({
            where: { id: transaction.invoice.id },
            data: { file: { connect: { id: fileRecord.id } } },
        });
    }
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
    if (data.student_id !== undefined) {
        transactionUpdateData.student = data.student_id
            ? { connect: { id: data.student_id } }
            : { disconnect: true };
    }
    if (data.benefactor_id !== undefined) {
        transactionUpdateData.benefactor = data.benefactor_id
            ? { connect: { id: data.benefactor_id } }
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
    // Prepare entity update based on amount difference and transaction type
    let entityUpdate = {};
    let entityWhere = {};
    let entityType = null;
    if (!amountDifference.equals(0) && current) {
        const isTopUp = current.type === "TOP_UP";
        const isDeduction = current.type === "DEDUCTION";
        if (current.student_id) {
            // Fetch current student balance
            const student = await prisma.student.findUnique({
                where: { id: current.student_id },
                select: { balance: true },
            });
            let newBalance = new Decimal(student.balance);
            // Apply the amount difference based on transaction type
            if (isTopUp) {
                newBalance = newBalance.plus(amountDifference);
            }
            else if (isDeduction) {
                newBalance = newBalance.minus(amountDifference);
            }
            entityUpdate = {
                total: {
                    increment: isTopUp
                        ? amountDifference
                        : isDeduction
                            ? amountDifference.negated()
                            : new Decimal(0),
                },
                balance: {
                    increment: isTopUp
                        ? amountDifference
                        : isDeduction
                            ? amountDifference.negated()
                            : new Decimal(0),
                },
                to_pay: {
                    set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
                },
            };
            entityWhere = { id: current.student_id };
            entityType = "student";
        }
        else if (current.benefactor_id) {
            // Fetch current benefactor balance
            const benefactor = await prisma.benefactor.findUnique({
                where: { id: current.benefactor_id },
                select: { balance: true },
            });
            let newBalance = new Decimal(benefactor.balance);
            // Apply the amount difference based on transaction type
            if (isTopUp) {
                newBalance = newBalance.plus(amountDifference);
            }
            else if (isDeduction) {
                newBalance = newBalance.minus(amountDifference);
            }
            entityUpdate = {
                balance: {
                    increment: isTopUp
                        ? amountDifference
                        : isDeduction
                            ? amountDifference.negated()
                            : new Decimal(0),
                },
                total: {
                    increment: isTopUp
                        ? amountDifference
                        : isDeduction
                            ? amountDifference.negated()
                            : new Decimal(0),
                },
                to_pay: {
                    set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
                },
            };
            entityWhere = { id: current.benefactor_id };
            entityType = "benefactor";
        }
    }
    // Update transaction, invoice, and entity atomically
    const [updatedTransaction] = await prisma.$transaction([
        prisma.creditTransaction.update({
            where: { id },
            data: {
                ...transactionUpdateData,
                invoice: Object.keys(invoiceUpdateData).length
                    ? { update: invoiceUpdateData }
                    : undefined,
            },
            include: creditTransactionInclude,
        }),
        ...(entityType && Object.keys(entityUpdate).length
            ? [
                entityType === "student"
                    ? prisma.student.update({ where: entityWhere, data: entityUpdate })
                    : prisma.benefactor.update({
                        where: entityWhere,
                        data: entityUpdate,
                    }),
            ]
            : []),
    ]);
    // Regenerate PDF and upload to S3, then update file metadata and connect to invoice
    if (updatedTransaction.invoice?.id) {
        const pdfBuffer = await getInvoicePDFService(updatedTransaction.invoice.id);
        const fileName = `Rechnung-${updatedTransaction.invoice.id}.pdf`;
        const file = {
            name: fileName,
            data: pdfBuffer,
            mimetype: "application/pdf",
            size: pdfBuffer.length,
        };
        // Find the invoice to get the file_id
        const invoice = await prisma.trainingInvoice.findUnique({
            where: { id: updatedTransaction.invoice.id },
            select: { file_id: true },
        });
        let fileRecord;
        if (invoice?.file_id) {
            // Update the existing file on S3 and DB
            ({ fileRecord } = await updateFileService({
                fileId: invoice.file_id,
                file,
                bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
            }));
        }
        else {
            // No file yet, upload new file and connect
            ({ fileRecord } = await uploadFileService({
                file,
                bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
            }));
            await prisma.trainingInvoice.update({
                where: { id: updatedTransaction.invoice.id },
                data: { file: { connect: { id: fileRecord.id } } },
            });
        }
    }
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
    // Delete transactions and adjust balances atomically
    await prisma.$transaction(async (tx) => {
        for (const id of ids) {
            const transaction = await tx.creditTransaction.findUnique({
                where: { id },
                include: { invoice: { include: { file: true } } },
            });
            // Delete associated file if exists (before transaction is deleted)
            if (transaction?.invoice?.file) {
                await deleteFileService(transaction.invoice.file.id, tx);
            }
            await tx.creditTransaction.delete({ where: { id } });
            const isTopUp = transaction.type === "TOP_UP";
            const isDeduction = transaction.type === "DEDUCTION";
            const amount = transaction.amount;
            const balanceUpdate = {
                total: {
                    decrement: isTopUp
                        ? amount
                        : isDeduction
                            ? amount.negated()
                            : new Decimal(0),
                },
                balance: {
                    decrement: isTopUp
                        ? amount
                        : isDeduction
                            ? amount.negated()
                            : new Decimal(0),
                },
                to_pay: {
                // recalculate to_pay after balance update
                // will be set below
                },
            };
            if (transaction.student_id) {
                // Fetch new balance after decrement
                const student = await tx.student.findUnique({
                    where: { id: transaction.student_id },
                    select: { balance: true },
                });
                const newBalance = new Decimal(student.balance).minus(isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0));
                await tx.student.update({
                    where: { id: transaction.student_id },
                    data: {
                        ...balanceUpdate,
                        to_pay: {
                            set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
                        },
                    },
                });
            }
            else if (transaction.benefactor_id) {
                // Fetch new balance after decrement
                const benefactor = await tx.benefactor.findUnique({
                    where: { id: transaction.benefactor_id },
                    select: { balance: true },
                });
                const newBalance = new Decimal(benefactor.balance).minus(isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0));
                await tx.benefactor.update({
                    where: { id: transaction.benefactor_id },
                    data: {
                        balance: balanceUpdate.balance,
                        total: balanceUpdate.total,
                        to_pay: {
                            set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
                        },
                    },
                });
            }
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