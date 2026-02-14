import { User, UserStatus, EntityType } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError } from "../../../middleware/appError.js";
import { UploadedFile } from "express-fileupload";
import { createUserAccountService, checkAccountExist } from "./account-service.js";
import { sendUserWelcomeEmailService } from "../fahrschule/studentEmailService.js";
import { logExistingSoftDeletionMany } from "../retention/deletion-service.js";
import { assignRoleToUser } from "./role-service.js";
import { logger } from "@/utils/logger.js";

// Standard include for user queries - get roles via Account → AccountRole → Role
const userInclude = {
  accounts: {
    where: { deleted_at: null },
    include: {
      account_roles: {
        where: { deleted_at: null },
        include: { role: true },
      },
    },
  },
  image: true,
};

// Transform user to flatten roles from accounts for API response
// This maintains backward compatibility with frontend expecting user.roles
function transformUserWithRoles(user: any): any {
  if (!user) {
    return user;
  }

  // Get all roles from all accounts (usually just one account per user)
  const allRoles = user.accounts?.flatMap((account: any) => account.account_roles || []) || [];

  // Keep accounts (without nested account_roles to avoid duplication) for role assignment
  const accountsSimplified =
    user.accounts?.map((account: any) => {
      const { account_roles: _, ...accountWithoutRoles } = account;
      return accountWithoutRoles;
    }) || [];

  return {
    ...user,
    accounts: accountsSimplified,
    roles: allRoles,
  };
}

// Return all users
async function getAllUsersService(): Promise<User[]> {
  const users = await prisma.user.findMany({
    where: {
      deleted_at: null,
      // Exclude system user (used for automated operations)
      accounts: { none: { provider: "system" } },
    },
    include: userInclude,
  });

  return users.map(transformUserWithRoles);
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
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ id }, { email }],
      deleted_at: null,
    },
    include: userInclude,
  });

  return transformUserWithRoles(user);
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

  const user = await prisma.user.update({
    where: { id },
    data: {
      ...userData,
      ...(imageId && { image_id: imageId }),
    },
    include: userInclude,
  });

  return transformUserWithRoles(user);
}

// Create new user (and automatically create an Account for authentication)
async function createUserService(
  data: Omit<User, "id" | "created_at" | "deleted_at" | "archived_at"> & {
    roles?: string | string[];
  },
  language: string = "de"
): Promise<User> {
  // Extract roles and discard temporary_password (no longer used, removed in migration)
  const {
    roles,
    temporary_password: _tp,
    ...userData
  } = data as typeof data & { temporary_password?: string };

  const user = await prisma.user.create({
    data: {
      ...userData,
    },
    include: userInclude,
  });

  // Automatically create an Account for the user if they have an email
  // This allows the user to be assigned roles (which are linked to accounts)
  if (user.email) {
    try {
      // Check if an account already exists for this user
      const accountExists = await checkAccountExist({
        entity_type: EntityType.USER,
        entity_id: user.id,
      });

      if (!accountExists) {
        const { verificationToken } = await createUserAccountService({
          email: user.email,
          entityId: user.id,
        });

        // Send welcome email with verification link (non-blocking)
        sendUserWelcomeEmailService({
          email: user.email,
          firstName: user.first_name || undefined,
          verificationToken,
          language: language as "de" | "en",
        }).catch(err => {
          logger.error("Failed to send user welcome email", err as Error);
        });
      }

      // Assign roles if provided
      if (roles) {
        const roleIds = Array.isArray(roles) ? roles : [roles];
        for (const roleId of roleIds) {
          try {
            await assignRoleToUser(user.id, roleId, language);
          } catch (roleError) {
            logger.error(`Failed to assign role ${roleId} to user`, roleError as Error);
          }
        }
      }

      // Re-fetch the user to include the newly created account and roles
      const updatedUser = await prisma.user.findUnique({
        where: { id: user.id },
        include: userInclude,
      });

      if (updatedUser) {
        return transformUserWithRoles(updatedUser);
      }
    } catch (accountError) {
      // Log the error but don't fail user creation
      logger.error("Failed to create account for user", accountError as Error);
    }
  }

  return transformUserWithRoles(user);
}

// Delete user (soft delete)
async function deleteUsersService(ids: string[], deletedBy?: string): Promise<boolean> {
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

  // Log to retention system for automated cleanup tracking
  if (deletedBy) {
    try {
      await logExistingSoftDeletionMany("User", ids, deletedBy, "Deleted via user management");
    } catch (error) {
      // Don't fail the deletion if logging fails
      logger.error("Failed to log user deletion to retention system", error as Error);
    }
  }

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
