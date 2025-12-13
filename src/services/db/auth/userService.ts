import { User, UserStatus } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "../../../middleware/appError.js";
import { UploadedFile } from "express-fileupload";

// Return all users
async function getAllUsersService(): Promise<User[]> {
  return prisma.user.findMany({
    where: { deleted_at: null },
    include: { roles: true, image: true },
  });
}

// Return single user
async function getUserService({
  id,
  email,
}: {
  id?: string;
  email?: string;
}): Promise<User | null> {
  // Make sure id is provided
  if (!id && !email) {
    throw new BadRequestError("No record specified.");
  }

  const recordExist = await checkUserExist({ id, email });

  if (!recordExist) {
    throw new NotFoundError(
      `User not found${id ? ` with id ${id}` : ""}${email ? ` with email ${email}` : ""}`
    );
  }
  return prisma.user.findFirst({
    where: {
      OR: [{ id }, { email }],
      deleted_at: null,
    },
    include: { roles: true, image: true },
  });
}

// Update user
async function updateUserService(
  id: string,
  data: Partial<User & { imageFile: UploadedFile }>
): Promise<User> {
  if (!id) {
    throw new BadRequestError("User ID is required");
  }

  const recordExist = await checkUserExist({ id: id });

  if (!recordExist) {
    throw new NotFoundError(`User not found with id ${id}`);
  }

  let imageId: string;
  // If imageFile is present, upload and get file id
  if (data.imageFile) {
    // Use robust upload utility
    const { uploadWithCleanup } = await import("@/services/files/robustFileOps.js");
    imageId = await uploadWithCleanup(data.imageFile);
  }

  // Remove imageFile from data before updating user
  const { imageFile: _, ...userData } = data;

  return prisma.user.update({
    where: { id },
    data: {
      ...userData,
      ...(imageId && { image_id: imageId }),
    },
    include: { roles: true, image: true },
  });
}

// Create new user
async function createUserService(
  data: Omit<User, "id" | "created_at" | "deleted_at" | "archived_at">
): Promise<User> {
  return prisma.user.create({
    data: {
      ...data,
    },
    include: { roles: true, image: true },
  });
}

// Delete user (soft delete)
async function deleteUsersService(ids: string[]): Promise<boolean> {
  for (const id of ids) {
    const recordExist = await checkUserExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      throw new NotFoundError(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }

  await prisma.user.updateMany({
    where: { id: { in: ids }, deleted_at: null },
    data: { deleted_at: new Date(), status: UserStatus.DEACTIVATED },
  });
  return true;
}

// Check user exists
async function checkUserExist({ email, id }: { email?: string; id?: string }): Promise<boolean> {
  if (!id && !email) {
    return false;
  }
  const record = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { id }],
      deleted_at: null,
    },
  });
  return !!record;
}

export {
  getAllUsersService,
  getUserService,
  createUserService,
  updateUserService,
  deleteUsersService,
  checkUserExist,
};
