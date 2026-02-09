import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAllEmailAccounts,
  getEmailAccount,
  createEmailAccount,
  updateEmailAccount,
  deleteEmailAccount,
  grantAccess,
  revokeAccess,
  getAccessList,
  testConnection,
  EmailAccountFilters,
  EmailAccountListOptions,
} from "../../services/db/email/email-account-service.js";
import {
  syncMailbox,
  syncAllFolders,
  testImapConnectionByAccountId,
  testImapConnection as testImapConnectionWithConfig,
  ImapConnectionConfig,
} from "../../services/email/imap-service.js";
import {
  testSmtpConnection as testSmtpConnectionWithConfig,
  SmtpConfig,
} from "../../services/email/smtp-service.js";
import {
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";
import { encryptPassword } from "../../services/email/email-encryption-service.js";
import { BadRequestError } from "../../middleware/appError.js";

/**
 * Frontend sends: email, username, password, imap_ssl, smtp_ssl
 * Backend expects: email_address, imap_username, smtp_username, imap_password_encrypted, smtp_password_encrypted, imap_secure, smtp_secure
 */
interface FrontendCreateEmailAccountData {
  email: string;
  name?: string;
  provider?: string;
  imap_host: string;
  imap_port: number;
  smtp_host: string;
  smtp_port: number;
  username: string;
  password: string;
  // Separate SSL settings for IMAP and SMTP
  imap_ssl?: boolean;
  smtp_ssl?: boolean;
  /** @deprecated Use imap_ssl and smtp_ssl instead */
  use_ssl?: boolean;
}

interface FrontendUpdateEmailAccountData {
  name?: string;
  imap_host?: string;
  imap_port?: number;
  smtp_host?: string;
  smtp_port?: number;
  username?: string;
  password?: string;
  // Separate SSL settings for IMAP and SMTP
  imap_ssl?: boolean;
  smtp_ssl?: boolean;
  /** @deprecated Use imap_ssl and smtp_ssl instead */
  use_ssl?: boolean;
}

// =============================================================================
// Response Transformation
// =============================================================================

/**
 * Transform database email account model to frontend format
 * Maps: email_address -> email, is_active -> status, etc.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function transformEmailAccountForFrontend(account: any) {
  return {
    id: account.id,
    email: account.email_address,
    name: account.name,
    provider: "IMAP" as const, // Default provider type for IMAP/SMTP accounts
    status: account.is_active ? ("ACTIVE" as const) : ("INACTIVE" as const),
    is_default: false, // TODO: Implement default account logic if needed
    last_sync_at: account.last_sync_at?.toISOString() || null,
    error_message: null,
    created_at: account.created_at?.toISOString(),
    updated_at: account.updated_at?.toISOString(),
    // Include additional fields for detailed views
    imap_host: account.imap_host,
    imap_port: account.imap_port,
    smtp_host: account.smtp_host,
    smtp_port: account.smtp_port,
    sync_frequency_minutes: account.sync_frequency_minutes,
    _count: account._count,
  };
}

// =============================================================================
// Email Account CRUD Controllers
// =============================================================================

/**
 * Get all email accounts with pagination and filtering
 */
export const getEmailAccounts = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { search, is_active, page, limit, sortBy, sortOrder } = req.query;

  const filters: EmailAccountFilters = {
    search: search as string,
    is_active: is_active === "true" ? true : is_active === "false" ? false : undefined,
  };

  const options: EmailAccountListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as "name" | "email_address" | "created_at" | "updated_at",
    sortOrder: sortOrder as "asc" | "desc",
  };

  const result = await getAllEmailAccounts(options);

  // Transform data to frontend format
  const transformedData = result.data.map(transformEmailAccountForFrontend);

  res.status(200).json({
    success: true,
    message: tSuccess("emailAccount.accounts_retrieved"),
    data: transformedData,
    pagination: result.pagination,
  });
});

/**
 * Get a single email account by ID
 */
export const getEmailAccountById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const account = await getEmailAccount(id);

  res.status(200).json({
    success: true,
    message: tSuccess("emailAccount.account_retrieved"),
    data: transformEmailAccountForFrontend(account),
  });
});

/**
 * Create a new email account
 * Transforms frontend data format to backend service format
 */
export const createNewEmailAccount = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const frontendData = req.body as FrontendCreateEmailAccountData;

  // Validate required fields
  if (!frontendData.email) {
    throw new BadRequestError(tError("email.email_account_required"));
  }
  if (!frontendData.username) {
    throw new BadRequestError(tError("validation.field_required", { field: "username" }));
  }
  if (!frontendData.password) {
    throw new BadRequestError(tError("validation.field_required", { field: "password" }));
  }

  // Encrypt the password
  const encryptedPassword = encryptPassword(frontendData.password);

  // Support both new separate SSL fields and legacy use_ssl field
  // Priority: imap_ssl/smtp_ssl > use_ssl > defaults
  const imapSecure = frontendData.imap_ssl ?? frontendData.use_ssl ?? true;
  const smtpSecure = frontendData.smtp_ssl ?? frontendData.use_ssl ?? false;

  // Transform frontend data to backend service format
  const serviceData = {
    email_address: frontendData.email,
    name: frontendData.name,
    // IMAP Configuration
    imap_host: frontendData.imap_host,
    imap_port: frontendData.imap_port,
    imap_secure: imapSecure,
    imap_username: frontendData.username,
    imap_password_encrypted: encryptedPassword,
    // SMTP Configuration
    smtp_host: frontendData.smtp_host,
    smtp_port: frontendData.smtp_port,
    smtp_secure: smtpSecure,
    smtp_username: frontendData.username,
    smtp_password_encrypted: encryptedPassword,
    // Settings
    is_active: true,
  };

  const account = await createEmailAccount(serviceData);

  res.status(201).json({
    success: true,
    message: tSuccess("emailAccount.account_created"),
    data: transformEmailAccountForFrontend(account),
  });
});

/**
 * Update an existing email account
 * Transforms frontend data format to backend service format
 */
export const updateExistingEmailAccount = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const { id } = req.params;
    const frontendData = req.body as FrontendUpdateEmailAccountData;

    // Build update data, only including fields that are provided

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const serviceData: Record<string, any> = {};

    if (frontendData.name !== undefined) {
      serviceData.name = frontendData.name;
    }
    if (frontendData.imap_host !== undefined) {
      serviceData.imap_host = frontendData.imap_host;
    }
    if (frontendData.imap_port !== undefined) {
      serviceData.imap_port = frontendData.imap_port;
    }
    if (frontendData.smtp_host !== undefined) {
      serviceData.smtp_host = frontendData.smtp_host;
    }
    if (frontendData.smtp_port !== undefined) {
      serviceData.smtp_port = frontendData.smtp_port;
    }
    // Handle separate SSL settings (with legacy fallback)
    if (frontendData.imap_ssl !== undefined) {
      serviceData.imap_secure = frontendData.imap_ssl;
    } else if (frontendData.use_ssl !== undefined) {
      serviceData.imap_secure = frontendData.use_ssl;
    }
    if (frontendData.smtp_ssl !== undefined) {
      serviceData.smtp_secure = frontendData.smtp_ssl;
    } else if (frontendData.use_ssl !== undefined) {
      serviceData.smtp_secure = frontendData.use_ssl;
    }
    if (frontendData.username !== undefined) {
      serviceData.imap_username = frontendData.username;
      serviceData.smtp_username = frontendData.username;
    }
    if (frontendData.password !== undefined && frontendData.password !== "") {
      const encryptedPassword = encryptPassword(frontendData.password);
      serviceData.imap_password_encrypted = encryptedPassword;
      serviceData.smtp_password_encrypted = encryptedPassword;
    }

    const account = await updateEmailAccount(id, serviceData);

    res.status(200).json({
      success: true,
      message: tSuccess("emailAccount.account_updated"),
      data: transformEmailAccountForFrontend(account),
    });
  }
);

/**
 * Delete (soft delete) an email account
 */
export const deleteExistingEmailAccount = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const { id } = req.params;
    await deleteEmailAccount(id);

    res.status(200).json({
      success: true,
      message: tSuccess("emailAccount.account_deleted"),
    });
  }
);

// =============================================================================
// Connection Test Controller
// =============================================================================

/**
 * Test IMAP/SMTP connection for an email account
 */
export const testEmailAccountConnection = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const { id } = req.params;
    const result = await testConnection(id);

    const overallSuccess = result.imap.success && result.smtp.success;

    // Collect errors from failed connections
    const errors: string[] = [];
    if (!result.imap.success) {
      errors.push(result.imap.message);
    }
    if (!result.smtp.success) {
      errors.push(result.smtp.message);
    }

    res.status(200).json({
      success: overallSuccess,
      message: overallSuccess
        ? tSuccess("emailAccount.connection_test_success")
        : tSuccess("emailAccount.connection_test_failed"),
      data: {
        imap_connected: result.imap.success,
        smtp_connected: result.smtp.success,
        ...(errors.length > 0 && { errors }),
      },
    });
  }
);

/**
 * Test IMAP/SMTP connection with provided credentials (before saving account)
 * Used by the frontend to validate credentials during account creation
 */
export const testConnectionWithCredentials = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess, tError } = createTranslationHelpers(language);

    const frontendData = req.body as FrontendCreateEmailAccountData;

    // Validate required fields
    if (!frontendData.username) {
      throw new BadRequestError(tError("validation.field_required", { field: "username" }));
    }
    if (!frontendData.password) {
      throw new BadRequestError(tError("validation.field_required", { field: "password" }));
    }
    if (!frontendData.imap_host) {
      throw new BadRequestError(tError("validation.field_required", { field: "imap_host" }));
    }
    if (!frontendData.smtp_host) {
      throw new BadRequestError(tError("validation.field_required", { field: "smtp_host" }));
    }

    // Support both new separate SSL fields and legacy use_ssl field
    const imapSecure = frontendData.imap_ssl ?? frontendData.use_ssl ?? true;
    const smtpSecure = frontendData.smtp_ssl ?? frontendData.use_ssl ?? false;

    // Build IMAP config (use raw password - not encrypted for testing)
    const imapConfig: ImapConnectionConfig = {
      host: frontendData.imap_host,
      port: frontendData.imap_port || 993,
      secure: imapSecure,
      username: frontendData.username,
      password: frontendData.password, // Raw password for testing
    };

    // Build SMTP config
    const smtpConfig: SmtpConfig = {
      host: frontendData.smtp_host,
      port: frontendData.smtp_port || 587,
      secure: smtpSecure,
      username: frontendData.username,
      password: frontendData.password, // Raw password for testing
    };

    // Test both IMAP and SMTP connections in parallel
    const [imapResult, smtpResult] = await Promise.all([
      testImapConnectionWithConfig(imapConfig),
      testSmtpConnectionWithConfig(smtpConfig),
    ]);

    const overallSuccess = imapResult.success && smtpResult.success;

    // Collect errors from failed connections
    const errors: string[] = [];
    if (!imapResult.success) {
      errors.push(imapResult.error || "IMAP connection failed");
    }
    if (!smtpResult.success) {
      errors.push(smtpResult.error || "SMTP connection failed");
    }

    res.status(200).json({
      success: overallSuccess,
      message: overallSuccess
        ? tSuccess("emailAccount.connection_test_success")
        : tError("emailAccount.connection_test_failed"),
      data: {
        imap_connected: imapResult.success,
        smtp_connected: smtpResult.success,
        ...(errors.length > 0 && { errors }),
      },
    });
  }
);

// =============================================================================
// Access Control Controllers
// =============================================================================

/**
 * Grant user access to an email account
 */
export const grantEmailAccountAccess = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const { account_id } = req.body;

  await grantAccess(id, account_id);

  res.status(201).json({
    success: true,
    message: tSuccess("emailAccount.access_granted"),
  });
});

/**
 * Revoke user access from an email account
 */
export const revokeEmailAccountAccess = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id, accountId } = req.params;

  await revokeAccess(id, accountId);

  res.status(200).json({
    success: true,
    message: tSuccess("emailAccount.access_revoked"),
  });
});

/**
 * Get list of users with access to an email account
 */
export const getEmailAccountAccessList = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const { id } = req.params;
    const accessList = await getAccessList(id);

    res.status(200).json({
      success: true,
      message: tSuccess("emailAccount.access_list_retrieved"),
      data: accessList,
    });
  }
);

// =============================================================================
// Email Sync Controllers
// =============================================================================

/**
 * Manually trigger email sync for an account
 * POST /api/v1/email/accounts/:id/sync
 * Query params: folder (optional) - Sync specific folder, defaults to INBOX
 *               full (optional) - If true, sync all folders
 */
export const syncEmailAccount = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const { id } = req.params;
  const { folder, full } = req.query;

  let result;

  if (full === "true") {
    // Full sync of all folders
    result = await syncAllFolders(id);
    res.status(200).json({
      success: true,
      message: tSuccess("emailAccount.sync_completed"),
      data: {
        totalSynced: result.totalSynced,
        folderResults: result.folderResults,
      },
    });
  } else {
    // Sync specific folder or INBOX
    const targetFolder = (folder as string) || "INBOX";
    result = await syncMailbox(id, { folder: targetFolder });

    const hasErrors = result.errors.length > 0;

    res.status(200).json({
      success: !hasErrors,
      message: hasErrors
        ? tSuccess("emailAccount.sync_completed_with_errors")
        : tSuccess("emailAccount.sync_completed"),
      data: {
        folder: targetFolder,
        synced: result.synced,
        errors: result.errors,
        lastUid: result.lastUid,
      },
    });
  }
});

/**
 * Test IMAP connection for an email account
 * POST /api/v1/email/accounts/:id/test-imap
 */
export const testImapConnection = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess, tError } = createTranslationHelpers(language);

  const { id } = req.params;

  const result = await testImapConnectionByAccountId(id);

  res.status(200).json({
    success: result.success,
    message: result.success
      ? tSuccess("emailAccount.imap_connection_test_success")
      : tError("emailAccount.imap_connection_test_failed"),
    data: {
      success: result.success,
      error: result.error,
      serverInfo: result.serverInfo,
    },
  });
});
