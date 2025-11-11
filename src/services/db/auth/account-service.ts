import {
  Account,
  EntityType,
  AccountRole,
  Session,
  DeviceSession,
  LoginLog,
  AuditLog,
  Prisma,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import {
  BadRequestError,
  NotFoundError,
  ConflictError,
  UnauthorizedError,
  ErrorFactory,
} from "../../../middleware/appError.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { serviceMessages } from "../../../utils/service-translation-helper.js";

// Extended Account type with relations
type AccountWithRelations = Account & {
  account_roles: AccountRole[];
  sessions: Session[];
  device_sessions: DeviceSession[];
  login_logs: LoginLog[];
  audit_logs: AuditLog[];
};

// Account creation data type
type CreateAccountData = {
  email: string;
  password?: string;
  entity_type: EntityType;
  entity_id: string;
  provider?: string;
  provider_account_id?: string;
  is_active?: boolean;
  email_verified?: boolean;
};

// Account update data type
type UpdateAccountData = Partial<Omit<Account, "id" | "created_at" | "entity_type" | "entity_id">>;

// Return all accounts
async function getAllAccountsService(): Promise<AccountWithRelations[]> {
  return prisma.account.findMany({
    where: { deleted_at: null },
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  }) as Promise<AccountWithRelations[]>;
}

// Return single account
async function getAccountService({
  id,
  email,
  entity_type,
  entity_id,
}: {
  id?: string;
  email?: string;
  entity_type?: EntityType;
  entity_id?: string;
}): Promise<AccountWithRelations | null> {
  // Make sure at least one identifier is provided
  if (!id && !email && !(entity_type && entity_id)) {
    throw new BadRequestError(
      "No record specified. Provide id, email, or entity_type + entity_id."
    );
  }

  const whereConditions: Prisma.AccountWhereInput[] = [];

  if (id) {
    whereConditions.push({ id });
  }
  if (email) {
    whereConditions.push({ email });
  }
  if (entity_type && entity_id) {
    whereConditions.push({
      AND: [{ entity_type }, { entity_id }],
    });
  }

  const recordExist = await checkAccountExist({
    id,
    email,
    entity_type,
    entity_id,
  });

  if (!recordExist) {
    throw new NotFoundError(`Account not found.`);
  }

  return prisma.account.findFirst({
    where: {
      OR: whereConditions,
      deleted_at: null,
    },
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  }) as Promise<AccountWithRelations | null>;
}

// Create new account
async function createAccountService(data: CreateAccountData): Promise<AccountWithRelations> {
  const { email, password, entity_type, entity_id, provider = "local", ...rest } = data;

  // Validate required fields
  if (!email || !entity_type || !entity_id) {
    throw new BadRequestError(
      serviceMessages.validation.fieldsRequired("Email, entity_type, and entity_id")
    );
  }

  // Check if account with email already exists
  const existingAccount = await checkAccountExist({ email });
  if (existingAccount) {
    throw new ConflictError(
      serviceMessages.validation.alreadyExists(`Account with email ${email}`)
    );
  }

  // Check if account for this entity already exists
  const existingEntityAccount = await checkAccountExist({
    entity_type,
    entity_id,
  });
  if (existingEntityAccount) {
    throw new ConflictError(
      serviceMessages.validation.alreadyExists(`Account for ${entity_type} with ID ${entity_id}`)
    );
  }

  // Validate the entity exists
  await validateEntity(entity_type, entity_id);

  // Hash password if provided
  let hashedPassword: string | undefined;
  if (password) {
    hashedPassword = await bcrypt.hash(password, 12);
  }

  return prisma.account.create({
    data: {
      email,
      password: hashedPassword,
      entity_type,
      entity_id,
      provider,
      ...rest,
    },
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  }) as Promise<AccountWithRelations>;
}

// Update account
async function updateAccountService(
  id: string,
  data: UpdateAccountData
): Promise<AccountWithRelations> {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("Account"));
  }

  const recordExist = await checkAccountExist({ id });

  if (!recordExist) {
    throw new NotFoundError(serviceMessages.validation.notFound(`Account with id ${id}`));
  }

  // Hash password if being updated
  const updateData = { ...data };
  if (updateData.password) {
    updateData.password = await bcrypt.hash(updateData.password, 12);
  }

  return prisma.account.update({
    where: { id },
    data: updateData,
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  }) as Promise<AccountWithRelations>;
}

// Delete accounts (soft delete)
async function deleteAccountsService(ids: string[]): Promise<boolean> {
  for (const id of ids) {
    const recordExist = await checkAccountExist({ id });

    if (!recordExist) {
      throw new NotFoundError(`Account not found! Cannot delete account with ID ${id}.`);
    }
  }

  await prisma.account.updateMany({
    where: { id: { in: ids }, deleted_at: null },
    data: {
      deleted_at: new Date(),
      is_active: false,
    },
  });

  return true;
}

// Check account exists
async function checkAccountExist({
  email,
  id,
  entity_type,
  entity_id,
}: {
  email?: string;
  id?: string;
  entity_type?: EntityType;
  entity_id?: string;
}): Promise<boolean> {
  if (!id && !email && !(entity_type && entity_id)) {
    return false;
  }

  const whereConditions = [];

  if (id) {
    whereConditions.push({ id });
  }
  if (email) {
    whereConditions.push({ email });
  }
  if (entity_type && entity_id) {
    whereConditions.push({
      AND: [{ entity_type }, { entity_id }],
    });
  }

  const record = await prisma.account.findFirst({
    where: {
      OR: whereConditions,
      deleted_at: null,
    },
  });

  return !!record;
}

// Authenticate account (login)
async function authenticateAccountService({
  email,
  password,
}: {
  email: string;
  password: string;
}): Promise<AccountWithRelations> {
  if (!email || !password) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Email and password"));
  }

  // Find account by email (including inactive ones to provide specific error messages)
  const account = await prisma.account.findFirst({
    where: {
      email,
      deleted_at: null,
    },
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  });

  if (!account) {
    throw new UnauthorizedError(serviceMessages.auth.accountNotFound());
  }

  // Check if account is active
  if (!account.is_active) {
    throw new UnauthorizedError(serviceMessages.auth.accountDeactivated());
  }

  if (!account.password) {
    throw new UnauthorizedError(serviceMessages.auth.noPasswordSet());
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, account.password);
  if (!isPasswordValid) {
    throw new UnauthorizedError(serviceMessages.auth.invalidCredentials());
  }

  // Update last login
  await prisma.account.update({
    where: { id: account.id },
    data: { last_login_at: new Date() },
  });

  return account as AccountWithRelations;
}

// Generate password reset token
async function generatePasswordResetTokenService(email: string): Promise<string> {
  const account = await prisma.account.findFirst({
    where: {
      email,
      deleted_at: null,
      is_active: true,
    },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  // Generate secure token
  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour from now

  // Save token to database
  await prisma.account.update({
    where: { id: account.id },
    data: {
      password_reset_token: resetToken,
      password_reset_expires: resetTokenExpiry,
    },
  });

  return resetToken;
}

// Reset password using token
async function resetPasswordService({
  token,
  newPassword,
}: {
  token: string;
  newPassword: string;
}): Promise<boolean> {
  if (!token || !newPassword) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Token and new password"));
  }

  const account = await prisma.account.findFirst({
    where: {
      password_reset_token: token,
      password_reset_expires: {
        gt: new Date(),
      },
      deleted_at: null,
    },
  });

  if (!account) {
    throw new UnauthorizedError(serviceMessages.auth.tokenInvalid());
  }

  // Hash new password
  const hashedPassword = await bcrypt.hash(newPassword, 12);

  // Update password and clear reset token
  await prisma.account.update({
    where: { id: account.id },
    data: {
      password: hashedPassword,
      password_reset_token: null,
      password_reset_expires: null,
    },
  });

  return true;
}

// Verify email
async function verifyEmailService(accountId: string): Promise<boolean> {
  const account = await checkAccountExist({ id: accountId });
  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  await prisma.account.update({
    where: { id: accountId },
    data: {
      email_verified: true,
      email_verified_at: new Date(),
    },
  });

  return true;
}

// Validate that the entity (User/Student/Instructor) exists
async function validateEntity(entity_type: EntityType, entity_id: string): Promise<void> {
  let exists = false;

  switch (entity_type) {
    case "USER":
      exists = !!(await prisma.user.findFirst({
        where: { id: entity_id, deleted_at: null },
      }));
      break;
    case "STUDENT":
      exists = !!(await prisma.student.findFirst({
        where: { id: entity_id, deleted_at: null },
      }));
      break;
    case "INSTRUCTOR":
      exists = !!(await prisma.drivingInstructor.findFirst({
        where: { id: entity_id, deleted_at: null },
      }));
      break;
    default:
      throw new BadRequestError(`Invalid entity type: ${entity_type}`);
  }

  if (!exists) {
    throw new NotFoundError(`${entity_type} with ID ${entity_id} not found.`);
  }
}

// Get account by entity
async function getAccountByEntityService(
  entity_type: EntityType,
  entity_id: string
): Promise<AccountWithRelations | null> {
  return getAccountService({ entity_type, entity_id });
}

// Create account for existing entity
async function createAccountForEntityService({
  entity_type,
  entity_id,
  email,
  password,
}: {
  entity_type: EntityType;
  entity_id: string;
  email: string;
  password?: string;
}): Promise<AccountWithRelations> {
  return createAccountService({
    email,
    password,
    entity_type,
    entity_id,
    is_active: true,
    email_verified: false,
  });
}

// Change account password (for authenticated users)
async function changePasswordService({
  accountId,
  currentPassword,
  newPassword,
}: {
  accountId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<AccountWithRelations> {
  if (!accountId || !currentPassword || !newPassword) {
    throw new BadRequestError(
      serviceMessages.validation.fieldsRequired("Account ID, current password, and new password")
    );
  }

  // Get the account
  const account = await prisma.account.findUnique({
    where: { id: accountId, deleted_at: null },
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.auth.accountNotFound());
  }

  if (!account.is_active) {
    throw ErrorFactory.accountDeactivated(account.id);
  }

  if (!account.password) {
    throw new UnauthorizedError(serviceMessages.auth.noPasswordSet());
  }

  // Verify current password
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, account.password);
  if (!isCurrentPasswordValid) {
    throw new UnauthorizedError(serviceMessages.auth.currentPasswordIncorrect());
  }

  // Ensure new password is different from current password
  const isSamePassword = await bcrypt.compare(newPassword, account.password);
  if (isSamePassword) {
    throw new BadRequestError(serviceMessages.auth.passwordMustBeDifferent());
  }

  // Hash the new password
  const hashedNewPassword = await bcrypt.hash(newPassword, 12);

  // Update the password
  const updatedAccount = await prisma.account.update({
    where: { id: accountId },
    data: {
      password: hashedNewPassword,
    },
    include: {
      account_roles: true,
      sessions: true,
      device_sessions: true,
      login_logs: true,
      audit_logs: true,
    },
  });

  return updatedAccount as AccountWithRelations;
}

export {
  getAllAccountsService,
  getAccountService,
  createAccountService,
  updateAccountService,
  deleteAccountsService,
  checkAccountExist,
  authenticateAccountService,
  generatePasswordResetTokenService,
  resetPasswordService,
  changePasswordService,
  verifyEmailService,
  getAccountByEntityService,
  createAccountForEntityService,
  validateEntity,
  type AccountWithRelations,
  type CreateAccountData,
  type UpdateAccountData,
};
