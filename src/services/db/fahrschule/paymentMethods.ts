import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import prisma from "../../../prismaClient.js";
import { Prisma, StudentPaymentMethod } from "@prisma/client";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Return all payment methods
async function getAllPaymentMethods() {
  const record = await prisma.studentPaymentMethod.findMany({
    where: { deleted_at: null },
    orderBy: { name: "asc" },
  });
  return record;
}

// Return single payment method
async function getPaymentMethod(id: string) {
  await checkPaymentMethodExist(id);
  const record = await prisma.studentPaymentMethod.findUnique({
    where: { id: id, deleted_at: null },
  });
  return record;
}

// Update payment method
async function updatePaymentMethod(id: string, data: Partial<StudentPaymentMethod>) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("payment method"));
  }

  await checkPaymentMethodExist(id);

  const record = await prisma.studentPaymentMethod.update({
    where: { id: id },
    data: data,
  });

  return record;
}

// Create new payment method
async function createPaymentMethod(data: StudentPaymentMethod) {
  // generate new id
  let paymentMethodID: string;
  let paymentMethodIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (paymentMethodIdExists) {
    paymentMethodID = generateUniqueNumericalID(30);
    paymentMethodIdExists = !!(await prisma.studentPaymentMethod.findUnique({
      where: { id: paymentMethodID },
    }));
  }

  const record = await prisma.studentPaymentMethod.create({
    data: { ...data, id: paymentMethodID },
  });

  return record;
}

// Delete payment method
async function deletePaymentMethods(ids: string[]): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("payment method"));
  }

  await checkPaymentMethodExist(ids);

  const res = await prisma.studentPaymentMethod.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return res;
}

// Check payment method exist
async function checkPaymentMethodExist(id: string | string[]): Promise<boolean> {
  if (typeof id === "string") {
    const record = await prisma.studentPaymentMethod.findUnique({
      where: {
        id: id,
      },
    });

    if (record === null) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment method"));
    }

    return record ? true : false;
  } else {
    const record = (await prisma.studentPaymentMethod.findMany({ where: { id: { in: id } } })).map(
      x => x.id
    );
    if (record.length < id.length) {
      // Extract missing ids
      const invalidIds = id.filter(x => !record.includes(x));

      if (invalidIds.length) {
        throw new NotFoundError(`Records not found! ${invalidIds.join(", ")}.`);
      }
    } else {
      return true;
    }
  }
}

export {
  getAllPaymentMethods,
  getPaymentMethod,
  createPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethods,
  checkPaymentMethodExist,
};
