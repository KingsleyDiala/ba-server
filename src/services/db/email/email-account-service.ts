import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { testImapConnectionByAccountId } from "@/services/email/imap-service.js";
import { testSmtpConnectionByAccountId } from "@/services/email/smtp-service.js";

// =============================================================================
// Types
// =============================================================================

export interface CreateEmailAccountInput {
  name: string;
  email_address: string;
  // IMAP Configuration
  imap_host: string;
  imap_port: number;
  imap_secure?: boolean;
  imap_username: string;
  imap_password_encrypted: string;
  // SMTP Configuration
  smtp_host: string;
  smtp_port: number;
  smtp_secure?: boolean;
  smtp_username: string;
  smtp_password_encrypted: string;
  // Settings
  is_active?: boolean;
  sync_frequency_minutes?: number;
}

export interface UpdateEmailAccountInput {
  name?: string;
  email_address?: string;
  // IMAP Configuration
  imap_host?: string;
  imap_port?: number;
  imap_secure?: boolean;
  imap_username?: string;
  imap_password_encrypted?: string;
  // SMTP Configuration
  smtp_host?: string;
  smtp_port?: number;
  smtp_secure?: boolean;
  smtp_username?: string;
  smtp_password_encrypted?: string;
  // Settings
  is_active?: boolean;
  sync_frequency_minutes?: number;
}

export interface EmailAccountFilters {
  search?: string;
  is_active?: boolean;
}

export interface EmailAccountListOptions {
  filters?: EmailAccountFilters;
  page?: number;
  limit?: number;
  sortBy?: "name" | "email_address" | "created_at" | "updated_at";
  sortOrder?: "asc" | "desc";
}

// =============================================================================
// Include Objects
// =============================================================================

const emailAccountInclude = {
  account_access: {
    include: {
      account: {
        select: {
          id: true,
          email: true,
          is_active: true,
        },
      },
    },
  },
  _count: {
    select: {
      emails: true,
      drafts: true,
      scheduled_emails: true,
      templates: true,
    },
  },
};

const emailAccountListInclude = {
  _count: {
    select: {
      emails: true,
      drafts: true,
      account_access: true,
    },
  },
};

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if an email account exists by ID
 */
async function checkEmailAccountExists(id: string): Promise<boolean> {
  const account = await prisma.emailAccount.findFirst({
    where: { id, deleted_at: null },
    select: { id: true },
  });
  return !!account;
}

/**
 * Check if email address is already in use
 */
async function checkEmailAddressInUse(email_address: string, excludeId?: string): Promise<boolean> {
  const existing = await prisma.emailAccount.findFirst({
    where: {
      email_address,
      deleted_at: null,
      ...(excludeId && { id: { not: excludeId } }),
    },
    select: { id: true },
  });
  return !!existing;
}

/**
 * Build Prisma where clause from filters
 */
function buildWhereClause(filters?: EmailAccountFilters) {
  const where: {
    deleted_at: null;
    is_active?: boolean;
    OR?: Array<{
      name?: { contains: string; mode: "insensitive" };
      email_address?: { contains: string; mode: "insensitive" };
    }>;
  } = {
    deleted_at: null,
  };

  if (!filters) {
    return where;
  }

  // Search across name and email_address
  if (filters.search) {
    const searchTerm = filters.search.trim();
    where.OR = [
      { name: { contains: searchTerm, mode: "insensitive" } },
      { email_address: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  // Active filter
  if (filters.is_active !== undefined) {
    where.is_active = filters.is_active;
  }

  return where;
}

// =============================================================================
// CRUD Operations
// =============================================================================

/**
 * Get all email accounts with pagination and filtering
 */
async function getAllEmailAccounts(options: EmailAccountListOptions = {}) {
  const { filters, page = 1, limit = 50, sortBy = "name", sortOrder = "asc" } = options;

  const where = buildWhereClause(filters);
  const skip = (page - 1) * limit;

  const [accounts, total] = await Promise.all([
    prisma.emailAccount.findMany({
      where,
      include: emailAccountListInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    prisma.emailAccount.count({ where }),
  ]);

  return {
    data: accounts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Get a single email account by ID with full details
 */
async function getEmailAccount(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.idRequired("email account"));
  }

  const account = await prisma.emailAccount.findFirst({
    where: { id, deleted_at: null },
    include: emailAccountInclude,
  });

  if (!account) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  return account;
}

/**
 * Create a new email account
 */
async function createEmailAccount(data: CreateEmailAccountInput) {
  // Check if email address is already in use (active accounts)
  const emailInUse = await checkEmailAddressInUse(data.email_address);
  if (emailInUse) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Email address"));
  }

  // Check if a soft-deleted account exists with this email — reactivate it
  const softDeleted = await prisma.emailAccount.findFirst({
    where: {
      email_address: data.email_address,
      deleted_at: { not: null },
    },
    select: { id: true },
  });

  if (softDeleted) {
    // Reactivate the soft-deleted account with the new data
    const account = await prisma.emailAccount.update({
      where: { id: softDeleted.id },
      data: {
        name: data.name,
        // IMAP Configuration
        imap_host: data.imap_host,
        imap_port: data.imap_port,
        imap_secure: data.imap_secure ?? true,
        imap_username: data.imap_username,
        imap_password_encrypted: data.imap_password_encrypted,
        // SMTP Configuration
        smtp_host: data.smtp_host,
        smtp_port: data.smtp_port,
        smtp_secure: data.smtp_secure ?? true,
        smtp_username: data.smtp_username,
        smtp_password_encrypted: data.smtp_password_encrypted,
        // Settings
        is_active: data.is_active ?? true,
        sync_frequency_minutes: data.sync_frequency_minutes ?? 5,
        // Reactivate
        deleted_at: null,
        last_sync_at: null,
      },
      include: emailAccountInclude,
    });

    return account;
  }

  const account = await prisma.emailAccount.create({
    data: {
      name: data.name,
      email_address: data.email_address,
      // IMAP Configuration
      imap_host: data.imap_host,
      imap_port: data.imap_port,
      imap_secure: data.imap_secure ?? true,
      imap_username: data.imap_username,
      imap_password_encrypted: data.imap_password_encrypted,
      // SMTP Configuration
      smtp_host: data.smtp_host,
      smtp_port: data.smtp_port,
      smtp_secure: data.smtp_secure ?? true,
      smtp_username: data.smtp_username,
      smtp_password_encrypted: data.smtp_password_encrypted,
      // Settings
      is_active: data.is_active ?? true,
      sync_frequency_minutes: data.sync_frequency_minutes ?? 5,
    },
    include: emailAccountInclude,
  });

  return account;
}

/**
 * Update an existing email account
 */
async function updateEmailAccount(id: string, data: UpdateEmailAccountInput) {
  const exists = await checkEmailAccountExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  // Check if email address is already in use by another account
  if (data.email_address) {
    const emailInUse = await checkEmailAddressInUse(data.email_address, id);
    if (emailInUse) {
      throw new ConflictError(serviceMessages.validation.alreadyExists("Email address"));
    }
  }

  const updateData: Record<string, unknown> = {};

  if (data.name !== undefined) {
    updateData.name = data.name;
  }
  if (data.email_address !== undefined) {
    updateData.email_address = data.email_address;
  }
  // IMAP Configuration
  if (data.imap_host !== undefined) {
    updateData.imap_host = data.imap_host;
  }
  if (data.imap_port !== undefined) {
    updateData.imap_port = data.imap_port;
  }
  if (data.imap_secure !== undefined) {
    updateData.imap_secure = data.imap_secure;
  }
  if (data.imap_username !== undefined) {
    updateData.imap_username = data.imap_username;
  }
  if (data.imap_password_encrypted !== undefined) {
    updateData.imap_password_encrypted = data.imap_password_encrypted;
  }
  // SMTP Configuration
  if (data.smtp_host !== undefined) {
    updateData.smtp_host = data.smtp_host;
  }
  if (data.smtp_port !== undefined) {
    updateData.smtp_port = data.smtp_port;
  }
  if (data.smtp_secure !== undefined) {
    updateData.smtp_secure = data.smtp_secure;
  }
  if (data.smtp_username !== undefined) {
    updateData.smtp_username = data.smtp_username;
  }
  if (data.smtp_password_encrypted !== undefined) {
    updateData.smtp_password_encrypted = data.smtp_password_encrypted;
  }
  // Settings
  if (data.is_active !== undefined) {
    updateData.is_active = data.is_active;
  }
  if (data.sync_frequency_minutes !== undefined) {
    updateData.sync_frequency_minutes = data.sync_frequency_minutes;
  }

  const account = await prisma.emailAccount.update({
    where: { id },
    data: updateData,
    include: emailAccountInclude,
  });

  return account;
}

/**
 * Soft delete an email account
 */
async function deleteEmailAccount(id: string): Promise<void> {
  const exists = await checkEmailAccountExists(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  await prisma.emailAccount.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

// =============================================================================
// Access Control Operations
// =============================================================================

/**
 * Grant an account access to an email account
 */
async function grantAccess(emailAccountId: string, accountId: string): Promise<void> {
  // Verify email account exists
  const emailAccountExists = await checkEmailAccountExists(emailAccountId);
  if (!emailAccountExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  // Verify account exists
  const accountExists = await prisma.account.findFirst({
    where: { id: accountId, is_active: true },
    select: { id: true },
  });
  if (!accountExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Account"));
  }

  // Check if access already exists
  const existingAccess = await prisma.emailAccountAccess.findFirst({
    where: {
      email_account_id: emailAccountId,
      account_id: accountId,
    },
  });

  if (existingAccess) {
    throw new ConflictError(serviceMessages.validation.alreadyExists("Access"));
  }

  await prisma.emailAccountAccess.create({
    data: {
      email_account_id: emailAccountId,
      account_id: accountId,
    },
  });
}

/**
 * Revoke an account's access to an email account
 */
async function revokeAccess(emailAccountId: string, accountId: string): Promise<void> {
  // Verify email account exists
  const emailAccountExists = await checkEmailAccountExists(emailAccountId);
  if (!emailAccountExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  // Find and delete the access record
  const access = await prisma.emailAccountAccess.findFirst({
    where: {
      email_account_id: emailAccountId,
      account_id: accountId,
    },
  });

  if (!access) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Access"));
  }

  await prisma.emailAccountAccess.delete({
    where: { id: access.id },
  });
}

/**
 * Get list of accounts with access to an email account
 */
async function getAccessList(emailAccountId: string) {
  // Verify email account exists
  const emailAccountExists = await checkEmailAccountExists(emailAccountId);
  if (!emailAccountExists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("EmailAccount"));
  }

  const accessList = await prisma.emailAccountAccess.findMany({
    where: {
      email_account_id: emailAccountId,
    },
    include: {
      account: {
        select: {
          id: true,
          email: true,
          is_active: true,
          entity_type: true,
          entity_id: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });

  return accessList;
}

/**
 * Check if an account has access to an email account
 */
async function hasAccess(emailAccountId: string, accountId: string): Promise<boolean> {
  const access = await prisma.emailAccountAccess.findFirst({
    where: {
      email_account_id: emailAccountId,
      account_id: accountId,
    },
    select: { id: true },
  });
  return !!access;
}

// =============================================================================
// Connection Test
// =============================================================================

/**
 * Test IMAP/SMTP connection for an existing email account
 */
async function testConnection(id: string): Promise<{
  imap: { success: boolean; message: string };
  smtp: { success: boolean; message: string };
}> {
  // Verify email account exists
  await getEmailAccount(id);

  // Test both connections in parallel
  const [imapResult, smtpResult] = await Promise.all([
    testImapConnectionByAccountId(id),
    testSmtpConnectionByAccountId(id),
  ]);

  return {
    imap: {
      success: imapResult.success,
      message: imapResult.success
        ? "IMAP connection successful"
        : imapResult.error || "IMAP connection failed",
    },
    smtp: {
      success: smtpResult.success,
      message: smtpResult.success
        ? "SMTP connection successful"
        : smtpResult.error || "SMTP connection failed",
    },
  };
}

// =============================================================================
// Exports
// =============================================================================

export {
  getAllEmailAccounts,
  getEmailAccount,
  createEmailAccount,
  updateEmailAccount,
  deleteEmailAccount,
  grantAccess,
  revokeAccess,
  getAccessList,
  hasAccess,
  testConnection,
  checkEmailAccountExists,
};
