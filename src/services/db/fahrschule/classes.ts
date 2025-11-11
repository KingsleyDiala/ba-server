import { Class, Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { generateUniqueAlphanumericID } from "../auxFunctions.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

// Return all classes
async function getAllClasses() {
  const record = await prisma.class.findMany({
    where: { deleted_at: null },
    orderBy: { name: "asc" },
    include: {
      training_details: { where: { deleted_at: null } },
    },
  });
  return record;
}

// Return single class
async function getClass(id: string) {
  await checkClassExist(id);
  const record = await prisma.class.findUnique({
    where: { id: id },
    include: {
      training_details: { where: { deleted_at: null } },
    },
  });
  return record;
}

// Create new class
async function createClass(data: Class) {
  // generate new id
  let classID: string;
  let classIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (classIdExists) {
    classID = generateUniqueAlphanumericID(20);
    classIdExists = !!(await prisma.class.findUnique({
      where: { id: classID },
    }));
  }

  const classData: Class = {
    ...data,
    id: classID,
  };
  const record = prisma.class.create({
    data: { ...classData },
    include: {
      training_details: { where: { deleted_at: null } },
    },
  });

  return record;
}

// Update class
async function updateClass(id: string, data: Class) {
  await checkClassExist(id);
  const record = await prisma.class.update({
    where: { id: id },
    data: data,
    include: {
      training_details: { where: { deleted_at: null } },
    },
  });

  return record;
}

// Delete class
async function deleteClasses(ids: string[]): Promise<Prisma.BatchPayload> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.idsRequired("class"));
  }

  await checkClassExist(ids);

  const res = await prisma.class.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return res;
}

// Check class exist
async function checkClassExist(id: string | string[]): Promise<boolean> {
  if (typeof id === "string") {
    const record = await prisma.class.findUnique({
      where: {
        id: id,
      },
    });
    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Class"));
    }

    return true;
  } else {
    if (!id.length) {
      throw new BadRequestError(serviceMessages.validation.idsRequired("class"));
    }
    const classes = (
      await prisma.class.findMany({
        where: { id: { in: id } },
        select: { id: true },
      })
    ).map(x => x.id);

    if (classes.length < id.length) {
      // Extract missing ids
      const invalidIds = id.filter(id => !classes.includes(id));
      if (invalidIds.length) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("class", invalidIds.join(", "))
        );
      }
    }
    return true;
  }
}

// Validate Instructor
async function validateClasses(ids: string | string[]): Promise<void> {
  if (!ids) {
    throw new BadRequestError(serviceMessages.validation.idRequired("class"));
  }

  if (Array.isArray(ids)) {
    const records = await prisma.class.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const classId = records.map(x => x.id);
      const invalidIds = ids.filter(id => !classId.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(`Invalid class ids: ${invalidIds.join(", ")}`);
      }
    }
  } else {
    const record = await prisma.class.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Class"));
    }
  }
}

export {
  getAllClasses,
  validateClasses,
  getClass,
  createClass,
  updateClass,
  deleteClasses,
  checkClassExist,
};
