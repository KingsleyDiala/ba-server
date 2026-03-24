import {
  Account,
  EntityType,
  AccountRole,
  Session,
  DeviceSession,
  LoginLog,
  AuditLog,
  Prisma,
  PushToken,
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
import {
  serviceMessages,
  createServiceMessages,
} from "../../../utils/service-translation-helper.js";
import { logExistingSoftDeletionMany } from "../retention/deletion-service.js";
import { ROLES } from "../../../constants/rbac.js";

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

// Delete accounts (soft delete) with safety guards
async function deleteAccountsService(
  ids: string[],
  performerAccountId: string,
  language: string = "de"
): Promise<boolean> {
  const sm = createServiceMessages(language);

  // Safety: prevent self-deletion
  if (ids.includes(performerAccountId)) {
    throw new BadRequestError(sm.role.cannotDeleteOwnAccount());
  }

  // Validate all accounts exist
  for (const id of ids) {
    const recordExist = await checkAccountExist({ id });
    if (!recordExist) {
      throw new NotFoundError(`Account not found! Cannot delete account with ID ${id}.`);
    }
  }

  // Safety: prevent deletion of SUPER_ADMIN accounts
  const superAdminAccounts = await prisma.account.findMany({
    where: {
      id: { in: ids },
      deleted_at: null,
      account_roles: {
        some: {
          deleted_at: null,
          role: { name: ROLES.SUPER_ADMIN, deleted_at: null },
        },
      },
    },
    select: { id: true },
  });

  if (superAdminAccounts.length > 0) {
    throw new BadRequestError(sm.role.cannotDeleteSuperAdmin());
  }

  await prisma.account.updateMany({
    where: { id: { in: ids }, deleted_at: null },
    data: {
      deleted_at: new Date(),
      is_active: false,
    },
  });

  // Log to retention system for automated cleanup tracking
  try {
    await logExistingSoftDeletionMany(
      "Account",
      ids,
      performerAccountId,
      "Deleted via account management"
    );
  } catch (error) {
    // Don't fail the deletion if logging fails
    console.error("Failed to log account deletion to retention system:", error);
  }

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

/**
 * Generate a 6-digit numeric password reset code (for mobile app flow).
 * Stores the code in password_reset_token with a 15-minute expiry.
 * Returns the code and the account's first name (for email personalization).
 */
async function generatePasswordResetCodeService(
  email: string
): Promise<{ code: string; firstName: string }> {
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

  // Generate 6-digit numeric code (zero-padded)
  const code = crypto.randomInt(0, 1000000).toString().padStart(6, "0");
  const codeExpiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  // Store code with a "code:" prefix to distinguish from hex tokens
  await prisma.account.update({
    where: { id: account.id },
    data: {
      password_reset_token: `code:${code}`,
      password_reset_expires: codeExpiry,
    },
  });

  // Get user name for email personalization
  let firstName = "Nutzer";
  try {
    if (account.entity_type === "USER") {
      const user = await prisma.user.findUnique({
        where: { id: account.entity_id },
        select: { first_name: true },
      });
      if (user?.first_name) {
        firstName = user.first_name;
      }
    } else if (account.entity_type === "STUDENT") {
      const student = await prisma.student.findUnique({
        where: { id: account.entity_id },
        select: { first_name: true },
      });
      if (student?.first_name) {
        firstName = student.first_name;
      }
    } else if (account.entity_type === "INSTRUCTOR") {
      const instructor = await prisma.drivingInstructor.findUnique({
        where: { id: account.entity_id },
        select: { first_name: true },
      });
      if (instructor?.first_name) {
        firstName = instructor.first_name;
      }
    }
  } catch {
    // Non-critical — use default name
  }

  return { code, firstName };
}

/**
 * Verify a 6-digit password reset code.
 * On success, generates a standard reset token (for use with resetPasswordService)
 * and clears the code (one-time use).
 * Returns the reset token.
 */
async function verifyPasswordResetCodeService({
  email,
  code,
}: {
  email: string;
  code: string;
}): Promise<string> {
  if (!email || !code) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Email and code"));
  }

  const account = await prisma.account.findFirst({
    where: {
      email,
      deleted_at: null,
      is_active: true,
      password_reset_token: `code:${code}`,
      password_reset_expires: {
        gt: new Date(),
      },
    },
  });

  if (!account) {
    throw new UnauthorizedError(serviceMessages.auth.tokenInvalid());
  }

  // Code is valid — generate a standard reset token for the confirm step
  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenExpiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  await prisma.account.update({
    where: { id: account.id },
    data: {
      password_reset_token: resetToken,
      password_reset_expires: resetTokenExpiry,
    },
  });

  return resetToken;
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

// Update push token for account
async function updatePushTokenService({
  accountId,
  pushToken,
  platform,
}: {
  accountId: string;
  pushToken: string | null;
  platform?: string;
}): Promise<Pick<Account, "id" | "push_token" | "push_token_platform" | "push_token_updated_at">> {
  if (!accountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("Account"));
  }

  const recordExist = await checkAccountExist({ id: accountId });

  if (!recordExist) {
    throw new NotFoundError(serviceMessages.validation.notFound(`Account with id ${accountId}`));
  }

  // Update the push token
  const updatedAccount = await prisma.account.update({
    where: { id: accountId },
    data: {
      push_token: pushToken,
      push_token_platform: platform || null,
      push_token_updated_at: new Date(),
    },
    select: {
      id: true,
      push_token: true,
      push_token_platform: true,
      push_token_updated_at: true,
    },
  });

  return updatedAccount;
}

// Get accounts with push tokens for notifications (multi-device support)
async function getAccountsWithPushTokensService(
  accountIds: string[]
): Promise<Array<{ id: string; tokens: Array<Pick<PushToken, "token" | "platform">> }>> {
  if (!accountIds || accountIds.length === 0) {
    return [];
  }

  // First get from the new push_tokens table
  const pushTokens = await prisma.pushToken.findMany({
    where: {
      account_id: { in: accountIds },
      is_active: true,
      account: {
        deleted_at: null,
        is_active: true,
      },
    },
    select: {
      account_id: true,
      token: true,
      platform: true,
    },
  });

  // Group tokens by account
  const tokensByAccount = new Map<string, Array<Pick<PushToken, "token" | "platform">>>();

  for (const pt of pushTokens) {
    if (!tokensByAccount.has(pt.account_id)) {
      tokensByAccount.set(pt.account_id, []);
    }
    tokensByAccount.get(pt.account_id)!.push({
      token: pt.token,
      platform: pt.platform,
    });
  }

  // Also check legacy push_token field on accounts for backward compatibility
  const accountsWithLegacyTokens = await prisma.account.findMany({
    where: {
      id: { in: accountIds },
      deleted_at: null,
      is_active: true,
      push_token: { not: null },
    },
    select: {
      id: true,
      push_token: true,
      push_token_platform: true,
    },
  });

  // Merge legacy tokens (avoid duplicates)
  for (const account of accountsWithLegacyTokens) {
    if (account.push_token) {
      if (!tokensByAccount.has(account.id)) {
        tokensByAccount.set(account.id, []);
      }
      const existingTokens = tokensByAccount.get(account.id)!;
      const alreadyExists = existingTokens.some(t => t.token === account.push_token);
      if (!alreadyExists) {
        existingTokens.push({
          token: account.push_token,
          platform: account.push_token_platform,
        });
      }
    }
  }

  // Convert to result array
  return Array.from(tokensByAccount.entries()).map(([id, tokens]) => ({
    id,
    tokens,
  }));
}

// Register push token for multi-device support
async function registerPushTokenService({
  accountId,
  token,
  platform,
  deviceId,
}: {
  accountId: string;
  token: string;
  platform?: string;
  deviceId?: string;
}): Promise<PushToken> {
  if (!accountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("Account"));
  }

  if (!token) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Push token"));
  }

  // Validate token format (Expo push tokens or native device tokens)
  const expoTokenRegex = /^Expo(nent)?PushToken\[[a-zA-Z0-9_-]+\]$/;
  const isExpoToken = expoTokenRegex.test(token);
  // Native tokens: APNs (64 hex chars) or FCM (long alphanumeric string)
  const isNativeToken = !isExpoToken && /^[a-zA-Z0-9:_-]{20,}$/.test(token);
  if (!isExpoToken && !isNativeToken) {
    throw new BadRequestError(
      "Invalid push token format. Must be a valid Expo or native device token."
    );
  }

  // Sanitize token (trim whitespace)
  const sanitizedToken = token.trim();

  // Validate token length
  if (sanitizedToken.length > 200) {
    throw new BadRequestError("Push token exceeds maximum length of 200 characters");
  }

  const accountExists = await checkAccountExist({ id: accountId });
  if (!accountExists) {
    throw new NotFoundError(serviceMessages.validation.notFound(`Account with id ${accountId}`));
  }

  // If deviceId is provided, remove any existing token for this device
  if (deviceId) {
    await prisma.pushToken.deleteMany({
      where: {
        account_id: accountId,
        device_id: deviceId,
      },
    });
  }

  // Sanitize device_id if provided
  const sanitizedDeviceId = deviceId ? deviceId.trim() : null;

  // Upsert the push token (update if same token exists, create otherwise)
  const pushToken = await prisma.pushToken.upsert({
    where: {
      account_id_token: {
        account_id: accountId,
        token: sanitizedToken,
      },
    },
    update: {
      platform: platform || null,
      device_id: sanitizedDeviceId,
      is_active: true,
      updated_at: new Date(),
    },
    create: {
      account_id: accountId,
      token: sanitizedToken,
      platform: platform || null,
      device_id: sanitizedDeviceId,
      is_active: true,
    },
  });

  // Also update legacy field for backward compatibility
  await prisma.account.update({
    where: { id: accountId },
    data: {
      push_token: sanitizedToken,
      push_token_platform: platform || null,
      push_token_updated_at: new Date(),
    },
  });

  return pushToken;
}

// Remove push token (for logout or unregister)
async function removePushTokenService({
  accountId,
  token,
  deviceId,
}: {
  accountId: string;
  token?: string;
  deviceId?: string;
}): Promise<number> {
  if (!accountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("Account"));
  }

  // Build where clause
  const whereClause: Prisma.PushTokenWhereInput = {
    account_id: accountId,
  };

  if (token) {
    whereClause.token = token;
  }

  if (deviceId) {
    whereClause.device_id = deviceId;
  }

  // Remove from push_tokens table
  const result = await prisma.pushToken.deleteMany({
    where: whereClause,
  });

  // Also clear legacy field if removing all tokens or specific token matches
  if (!token && !deviceId) {
    // Removing all tokens for account
    await prisma.account.update({
      where: { id: accountId },
      data: {
        push_token: null,
        push_token_platform: null,
        push_token_updated_at: new Date(),
      },
    });
  } else if (token) {
    // Check if removed token was the legacy token
    const account = await prisma.account.findUnique({
      where: { id: accountId },
      select: { push_token: true },
    });

    if (account?.push_token === token) {
      await prisma.account.update({
        where: { id: accountId },
        data: {
          push_token: null,
          push_token_platform: null,
          push_token_updated_at: new Date(),
        },
      });
    }
  }

  return result.count;
}

// Get all push tokens for an account
async function getAccountPushTokensService(accountId: string): Promise<PushToken[]> {
  if (!accountId) {
    throw new BadRequestError(serviceMessages.validation.idRequired("Account"));
  }

  return prisma.pushToken.findMany({
    where: {
      account_id: accountId,
      is_active: true,
    },
    orderBy: {
      updated_at: "desc",
    },
  });
}

// Deactivate stale/invalid push tokens
async function deactivatePushTokenService(token: string): Promise<void> {
  await prisma.pushToken.updateMany({
    where: { token },
    data: { is_active: false },
  });

  // Also clear from legacy field if matches
  await prisma.account.updateMany({
    where: { push_token: token },
    data: {
      push_token: null,
      push_token_platform: null,
    },
  });
}

// ============================================================
// STUDENT ONBOARDING FUNCTIONS
// ============================================================

/**
 * Create a student account without password (passwordless onboarding)
 * Generates a 48-hour email verification token
 */
async function createStudentAccountService({
  email,
  entityId,
}: {
  email: string;
  entityId: string;
}): Promise<{ account: Account; verificationToken: string }> {
  if (!email || !entityId) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Email and student ID"));
  }

  // Check if account with email already exists
  const existingAccount = await checkAccountExist({ email });
  if (existingAccount) {
    throw new ConflictError(serviceMessages.auth.accountAlreadyExists());
  }

  // Check if account for this student already exists
  const existingEntityAccount = await checkAccountExist({
    entity_type: "STUDENT",
    entity_id: entityId,
  });
  if (existingEntityAccount) {
    throw new ConflictError(
      serviceMessages.validation.alreadyExists(`Account for student with ID ${entityId}`)
    );
  }

  // Validate the student exists
  await validateEntity("STUDENT", entityId);

  // Generate 48-hour verification token
  const verificationToken = crypto.randomBytes(32).toString("hex");
  const verificationExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

  // Create account WITHOUT password
  const account = await prisma.account.create({
    data: {
      email,
      password: null, // No password initially
      entity_type: "STUDENT",
      entity_id: entityId,
      provider: "local",
      is_active: true,
      email_verified: false,
      email_verification_token: verificationToken,
      email_verification_expires: verificationExpiry,
    },
  });

  // Auto-assign STUDENT role
  const studentRole = await prisma.role.findUnique({ where: { name: ROLES.STUDENT } });
  if (studentRole) {
    await prisma.accountRole.create({
      data: { account_id: account.id, role_id: studentRole.id },
    });
  }

  return { account, verificationToken };
}

/**
 * Verify email using verification token
 * Returns the account and generates a 24-hour initial setup token for password setup
 */
async function verifyEmailWithTokenService(token: string): Promise<{
  account: Account;
  initialSetupToken: string;
}> {
  if (!token) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Verification token"));
  }

  // Find account with valid verification token
  const account = await prisma.account.findFirst({
    where: {
      email_verification_token: token,
      email_verification_expires: {
        gt: new Date(),
      },
      deleted_at: null,
    },
  });

  if (!account) {
    throw new UnauthorizedError(serviceMessages.auth.invalidVerificationToken());
  }

  // Check if already verified
  if (account.email_verified) {
    throw new BadRequestError(serviceMessages.auth.emailAlreadyVerified());
  }

  // Generate 24-hour initial setup token for password setup
  const initialSetupToken = crypto.randomBytes(32).toString("hex");
  const setupTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

  // Update account: mark as verified, clear verification token, set setup token
  const updatedAccount = await prisma.account.update({
    where: { id: account.id },
    data: {
      email_verified: true,
      email_verified_at: new Date(),
      email_verification_token: null,
      email_verification_expires: null,
      initial_setup_token: initialSetupToken,
      initial_setup_expires: setupTokenExpiry,
    },
  });

  return { account: updatedAccount, initialSetupToken };
}

/**
 * Set initial password using setup token (for new student accounts)
 * This is only allowed for accounts that have no password set
 */
async function setInitialPasswordService({
  token,
  password,
}: {
  token: string;
  password: string;
}): Promise<Account> {
  if (!token || !password) {
    throw new BadRequestError(
      serviceMessages.validation.fieldsRequired("Setup token and password")
    );
  }

  // Find account with valid setup token
  const account = await prisma.account.findFirst({
    where: {
      initial_setup_token: token,
      initial_setup_expires: {
        gt: new Date(),
      },
      deleted_at: null,
    },
  });

  if (!account) {
    throw new UnauthorizedError(serviceMessages.auth.invalidSetupToken());
  }

  // Security check: ensure account has no password set (prevent re-use of token)
  if (account.password) {
    throw new BadRequestError(serviceMessages.auth.passwordAlreadySet());
  }

  // Hash password with bcrypt (12 rounds)
  const hashedPassword = await bcrypt.hash(password, 12);

  // Update account: set password, clear setup token
  const updatedAccount = await prisma.account.update({
    where: { id: account.id },
    data: {
      password: hashedPassword,
      initial_setup_token: null,
      initial_setup_expires: null,
    },
  });

  return updatedAccount;
}

/**
 * Resend email verification token
 * Returns null if account not found (to prevent email enumeration)
 */
async function resendVerificationTokenService(email: string): Promise<string | null> {
  if (!email) {
    return null; // Silent fail to prevent enumeration
  }

  // Find account by email
  const account = await prisma.account.findFirst({
    where: {
      email,
      deleted_at: null,
      is_active: true,
    },
  });

  if (!account) {
    return null; // Silent fail to prevent email enumeration
  }

  // Check if already verified
  if (account.email_verified) {
    return null; // Already verified, no need to resend
  }

  // Generate new 48-hour verification token
  const verificationToken = crypto.randomBytes(32).toString("hex");
  const verificationExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

  // Update account with new token
  await prisma.account.update({
    where: { id: account.id },
    data: {
      email_verification_token: verificationToken,
      email_verification_expires: verificationExpiry,
    },
  });

  return verificationToken;
}

/**
 * Get account by verification token (for sending set-password email)
 */
async function getAccountByVerificationTokenService(token: string): Promise<Account | null> {
  if (!token) {
    return null;
  }

  return prisma.account.findFirst({
    where: {
      email_verification_token: token,
      email_verification_expires: {
        gt: new Date(),
      },
      deleted_at: null,
    },
  });
}

/**
 * Get account by initial setup token
 */
async function getAccountBySetupTokenService(token: string): Promise<Account | null> {
  if (!token) {
    return null;
  }

  return prisma.account.findFirst({
    where: {
      initial_setup_token: token,
      initial_setup_expires: {
        gt: new Date(),
      },
      deleted_at: null,
    },
  });
}

/**
 * Create a user account without password (email-based onboarding)
 * Generates a 48-hour email verification token
 */
async function createUserAccountService({
  email,
  entityId,
}: {
  email: string;
  entityId: string;
}): Promise<{ account: Account; verificationToken: string }> {
  if (!email || !entityId) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("Email and user ID"));
  }

  // Check if account with email already exists
  const existingAccount = await checkAccountExist({ email });
  if (existingAccount) {
    throw new ConflictError(serviceMessages.auth.accountAlreadyExists());
  }

  // Check if account for this user already exists
  const existingEntityAccount = await checkAccountExist({
    entity_type: "USER",
    entity_id: entityId,
  });
  if (existingEntityAccount) {
    throw new ConflictError(
      serviceMessages.validation.alreadyExists(`Account for user with ID ${entityId}`)
    );
  }

  // Validate the user exists
  await validateEntity("USER", entityId);

  // Generate 48-hour verification token
  const verificationToken = crypto.randomBytes(32).toString("hex");
  const verificationExpiry = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

  // Create account WITHOUT password
  const account = await prisma.account.create({
    data: {
      email,
      password: null, // No password initially - user sets via email flow
      entity_type: "USER",
      entity_id: entityId,
      provider: "local",
      is_active: true,
      email_verified: false,
      email_verification_token: verificationToken,
      email_verification_expires: verificationExpiry,
    },
  });

  return { account, verificationToken };
}

// ============================================================
// END ONBOARDING FUNCTIONS
// ============================================================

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
  generatePasswordResetCodeService,
  verifyPasswordResetCodeService,
  resetPasswordService,
  changePasswordService,
  verifyEmailService,
  getAccountByEntityService,
  createAccountForEntityService,
  validateEntity,
  updatePushTokenService,
  getAccountsWithPushTokensService,
  // Multi-device push token support
  registerPushTokenService,
  removePushTokenService,
  getAccountPushTokensService,
  deactivatePushTokenService,
  // Onboarding functions
  createStudentAccountService,
  createUserAccountService,
  verifyEmailWithTokenService,
  setInitialPasswordService,
  resendVerificationTokenService,
  getAccountByVerificationTokenService,
  getAccountBySetupTokenService,
  type AccountWithRelations,
  type CreateAccountData,
  type UpdateAccountData,
};
