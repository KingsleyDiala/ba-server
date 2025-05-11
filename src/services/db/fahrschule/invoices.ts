import {
  BadRequestError,
  NotFoundError,
} from "../../../../src/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { TrainingInvoice } from "@prisma/client";

// Return all invoices
async function getAllInvoicesService() {
  const record = await prisma.trainingInvoice.findMany({
    where: { deleted_at: null },
  });
  return record;
}

// Return single invoice
async function getInvoiceService(id: string) {
  const record = await prisma.trainingInvoice.findUnique({
    where: { id: id, deleted_at: null },
  });
  return record;
}

// Update invoice
async function updateInvoiceService({
  id,
  data,
}: {
  id: string;
  data: TrainingInvoice;
}) {
  const record = await prisma.trainingInvoice.update({
    where: { id: id },
    data: data,
  });

  return record;
}

// Create new invoice
async function createInvoiceService(data: TrainingInvoice) {
  const record = prisma.trainingInvoice.create({
    data: data,
  });

  return record;
}

// Delete invoice
async function deleteInvoicesService(ids: string[]): Promise<boolean> {
  await prisma.trainingInvoice.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return true;
}

// Check invoice exist
async function checkInvoiceExist(id: string): Promise<boolean> {
  const record = await prisma.student.findUnique({
    where: { id: id },
  });

  return record ? true : false;
}

async function validateInvoice(ids: string | string[]): Promise<void> {
  if (!ids) throw new BadRequestError("Provide an invoice id.");

  if (Array.isArray(ids)) {
    const records = await prisma.trainingInvoice.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const invoice = records.map((x) => x.id);
      const invalidIds = ids.filter((id) => !invoice.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          `Invalid invoices ids: ${invalidIds.join(", ")}`
        );
      }
    }
  } else {
    const record = await prisma.trainingInvoice.findUnique({
      where: { id: ids },
    });

    if (!record) throw new NotFoundError(`Invalid invoice id: ${ids}`);
  }
}

export {
  getAllInvoicesService,
  getInvoiceService,
  createInvoiceService,
  updateInvoiceService,
  deleteInvoicesService,
  checkInvoiceExist,
  validateInvoice,
};
