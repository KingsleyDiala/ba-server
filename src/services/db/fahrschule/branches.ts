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

export interface OpeningHoursEntry {
  day: string;
  open: string;
  close: string;
  closed?: boolean;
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
  latitude?: number | null;
  longitude?: number | null;
  is_main?: boolean;
  opening_hours?: Prisma.InputJsonValue | null;
};

// Create new branch
async function createBranch(data: CreateBranchType, tx?: Prisma.TransactionClient) {
  const executeCreate = async (client: Prisma.TransactionClient | typeof prisma) => {
    // generate new id
    let branchID!: string;
    let branchIdExists: boolean = true;

    // Generate new id if id already assigned to a user.
    while (branchIdExists) {
      branchID = generateUniqueAlphanumericID(20);
      branchIdExists = !!(await client.branch.findUnique({
        where: { id: branchID },
      }));
    }

    // If setting this branch as main, unset all others first
    if (data.is_main === true) {
      await client.branch.updateMany({
        where: { is_main: true },
        data: { is_main: false },
      });
    }

    const body = {
      ...data,
      id: branchID,
    };
    const record = await client.branch.create({
      data: body,
    });

    return record;
  };

  // If already inside a transaction, use it; otherwise create one
  if (tx) {
    return executeCreate(tx);
  }

  return prisma.$transaction(async txClient => {
    return executeCreate(txClient);
  });
}

// Update branch
async function updateBranch(
  id: string,
  data: Partial<CreateBranchType>,
  tx?: Prisma.TransactionClient
) {
  const executeUpdate = async (client: Prisma.TransactionClient | typeof prisma) => {
    await checkBranchExist(id, client as Prisma.TransactionClient);

    // If setting this branch as main, unset all others first
    if (data.is_main === true) {
      await client.branch.updateMany({
        where: { id: { not: id }, is_main: true },
        data: { is_main: false },
      });
    }

    const record = await client.branch.update({
      where: { id: id },
      data: data,
    });

    return record;
  };

  // If already inside a transaction, use it; otherwise create one
  if (tx) {
    return executeUpdate(tx);
  }

  return prisma.$transaction(async txClient => {
    return executeUpdate(txClient);
  });
}

// Pre-delete check — count related active records
export type BranchDependencies = {
  branch_id: string;
  branch_name: string;
  students: number;
  instructors: number;
  vehicles: number;
  theory_courses: number;
  kompaktkurse: number;
  training_courses: number;
  contacts: number;
  total: number;
  safe_to_delete: boolean;
};

async function checkBranchDependencies(
  id: string,
  tx?: Prisma.TransactionClient
): Promise<BranchDependencies> {
  const client = tx || prisma;
  const branch = await client.branch.findFirst({ where: { id, deleted_at: null } });
  if (!branch) throw new NotFoundError(serviceMessages.validation.recordNotFound("Branch"));

  const [students, instructors, vehicles, theoryCourses, kompaktkurse, trainingCourses, contacts] =
    await Promise.all([
      client.student.count({ where: { branch_id: id, deleted_at: null, archived_at: null } }),
      client.drivingInstructor.count({ where: { branches: { some: { id } }, deleted_at: null } }),
      client.vehicle.count({ where: { branches: { some: { id } }, deleted_at: null } }),
      client.websiteTheoryCourse.count({ where: { branch_id: id, deleted_at: null } }),
      client.websiteTheoryKompaktkurs.count({ where: { branch_id: id, deleted_at: null } }),
      client.trainingCourse.count({ where: { branch_id: id, deleted_at: null } }),
      client.contact.count({ where: { branch_id: id, deleted_at: null } }),
    ]);

  const total =
    students + instructors + vehicles + theoryCourses + kompaktkurse + trainingCourses + contacts;

  return {
    branch_id: id,
    branch_name: branch.name,
    students,
    instructors,
    vehicles,
    theory_courses: theoryCourses,
    kompaktkurse,
    training_courses: trainingCourses,
    contacts,
    total,
    safe_to_delete: total === 0,
  };
}

// Delete a single branch (soft delete)
async function deleteBranch(id: string, tx?: Prisma.TransactionClient) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("branch"));
  }

  await checkBranchExist(id, tx);

  const client = tx || prisma;
  return client.branch.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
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

export {
  getAllBranches,
  getBranch,
  createBranch,
  updateBranch,
  deleteBranch,
  checkBranchExist,
  checkBranchDependencies,
};
