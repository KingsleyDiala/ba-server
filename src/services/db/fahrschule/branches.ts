import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Return all branches
async function getAllBranches(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  const record = await client.branch.findMany({
    where: { deleted_at: null },
    orderBy: { name: "asc" },
  });
  return record;
}

// Return single branch
async function getBranch(id: string, tx?: Prisma.TransactionClient) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("branch"));
  }

  await checkBranchExist(id, tx);

  const client = tx || prisma;
  const record = await client.branch.findUnique({
    where: { id: id, deleted_at: null },
  });
  return record;
}

export type CreateBranchType = {
  name: string;
  address: string;
  postcode: string;
  city: string;
  is_active: boolean;
  country: string;
  email?: string;
  phone?: string;
};

// Create new branch
async function createBranch(data: CreateBranchType, tx?: Prisma.TransactionClient) {
  // generate new id
  let branchID: string;
  let branchIdExists: boolean = true;
  const client = tx || prisma;

  // Generate new id if id already assigned to a user.
  while (branchIdExists) {
    branchID = generateUniqueAlphanumericID(20);
    branchIdExists = !!(await client.branch.findUnique({
      where: { id: branchID },
    }));
  }

  const body = {
    ...data,
    id: branchID,
  };
  const record = client.branch.create({
    data: body,
  });

  return record;
}

// Update branch
async function updateBranch(
  id: string,
  data: Partial<CreateBranchType>,
  tx?: Prisma.TransactionClient
) {
  await checkBranchExist(id, tx);

  const client = tx || prisma;
  const record = await client.branch.update({
    where: { id: id },
    data: data,
  });

  return record;
}

// Delete branch
async function deleteBranches(
  ids: string[],
  tx?: Prisma.TransactionClient
): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("branch"));
  }

  await checkBranchExist(ids, tx);

  const client = tx || prisma;
  const deletedBranches = await client.branch.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return deletedBranches;
}

// Check branch exist
async function checkBranchExist(
  id: string | string[],
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  const client = tx || prisma;
  if (typeof id === "string") {
    const record = await client.branch.findUnique({
      where: {
        id: id,
      },
    });

    if (record === null) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));
    }

    return record ? true : false;
  } else {
    const record = (await client.branch.findMany({ where: { id: { in: id } } })).map(x => x.id);
    if (record.length < id.length) {
      // Extract missing ids
      const invalidIds = id.filter(x => !record.includes(x));

      if (invalidIds.length) {
        throw new NotFoundError(
          `Record not found! Cannot update branch with id ${invalidIds.join(", ")}.`
        );
      }
    } else {
      return true;
    }
  }
}

export { getAllBranches, getBranch, createBranch, updateBranch, deleteBranches, checkBranchExist };
