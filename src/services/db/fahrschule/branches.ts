import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../middleware/appError.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";

// Return all branches
async function getAllBranches() {
  const record = await prisma.branch.findMany({
    where: { deleted_at: null },
    orderBy: { name: "asc" },
  });
  return record;
}

// Return single branch
async function getBranch(id: string) {
  if (!id) throw new BadRequestError("An id is required!");

  await checkBranchExist(id);

  const record = await prisma.branch.findUnique({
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
};

// Create new branch
async function createBranch(data: CreateBranchType) {
  // generate new id
  let branchID: string;
  let branchIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (branchIdExists) {
    branchID = generateUniqueAlphanumericID(20);
    branchIdExists = !!(await prisma.branch.findUnique({
      where: { id: branchID },
    }));
  }

  const body = {
    ...data,
    id: branchID,
  };
  const record = prisma.branch.create({
    data: body,
  });

  return record;
}

// Update branch
async function updateBranch(id: string, data: Partial<CreateBranchType>) {
  await checkBranchExist(id);

  const record = await prisma.branch.update({
    where: { id: id },
    data: data,
  });

  return record;
}

// Delete branch
async function deleteBranches(ids: string[]): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError("Missing branch IDs.");
  }

  await checkBranchExist(ids);

  const deletedBranches = await prisma.branch.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return deletedBranches;
}

// Check branch exist
async function checkBranchExist(id: string | string[]): Promise<boolean> {
  if (typeof id === "string") {
    const record = await prisma.branch.findUnique({
      where: {
        id: id,
      },
    });

    if (record === null) {
      throw new NotFoundError(
        `Record not found! Cannot update branch with id ${id}.`
      );
    }

    return record ? true : false;
  } else {
    const record = (
      await prisma.branch.findMany({ where: { id: { in: id } } })
    ).map((x) => x.id);
    if (record.length < id.length) {
      // Extract missing ids
      const invalidIds = id.filter((x) => !record.includes(x));

      if (invalidIds.length) {
        throw new NotFoundError(
          `Record not found! Cannot update branch with id ${invalidIds.join(
            ", "
          )}.`
        );
      }
    } else return true;
  }
}

export {
  getAllBranches,
  getBranch,
  createBranch,
  updateBranch,
  deleteBranches,
  checkBranchExist,
};
