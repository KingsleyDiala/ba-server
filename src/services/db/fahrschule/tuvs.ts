import { Prisma, Tuv } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Return all tuvs
async function getAllTuvs(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  const record = await client.tuv.findMany({
    where: { deleted_at: null },
  });
  return record;
}

// Return single tuv
async function getTuv(id: string, tx?: Prisma.TransactionClient) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("tuv"));
  }

  await checkTuvExist(id, tx);

  const client = tx || prisma;
  const record = await client.tuv.findUnique({
    where: { id: id, deleted_at: null },
  });
  return record;
}

// Create new tuv
async function createTuv(data: Tuv, tx?: Prisma.TransactionClient) {
  // generate new id
  let tuvID: string;
  let tuvIdExists: boolean = true;
  const client = tx || prisma;

  // Generate new id if id already assigned to a user.
  while (tuvIdExists) {
    tuvID = generateUniqueAlphanumericID(20);
    tuvIdExists = !!(await client.tuv.findUnique({ where: { id: tuvID } }));
  }

  const updatedData: Tuv = {
    ...data,
    id: tuvID,
  };

  const record = client.tuv.create({
    data: updatedData,
  });

  return record;
}

// Update tuv
async function updateTuv(id: string, data: Partial<Tuv>, tx?: Prisma.TransactionClient) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("tuv"));
  }

  await checkTuvExist(id, tx);

  const client = tx || prisma;
  const record = await client.tuv.update({
    where: { id: id },
    data: data,
  });

  return record;
}

// Delete tuv
async function deleteTuvs(
  ids: string[],
  tx?: Prisma.TransactionClient
): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("tuv"));
  }

  await checkTuvExist(ids, tx);

  const client = tx || prisma;
  const res = await client.tuv.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return res;
}

// Check tuv exist
async function checkTuvExist(
  id: string | string[],
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;
  if (typeof id === "string") {
    const record = await client.tuv.findUnique({
      where: {
        id: id,
      },
    });

    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Tuv"));
    } else {
      return true;
    }
  } else {
    const record = (await client.tuv.findMany({ where: { id: { in: id } } })).map(x => x.id);
    if (record.length < id.length) {
      // Extract missing ids
      const invalidIds = id.filter(x => !record.includes(x));

      if (invalidIds.length) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("tuv", invalidIds.join(", "))
        );
      }
    } else {
      return true;
    }
  }
}

export { getAllTuvs, getTuv, createTuv, updateTuv, deleteTuvs, checkTuvExist };
