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
  getLanguageFromReq,
  createTranslationHelpers,
} from "../../utils/response-translation-helper.js";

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

  res.status(200).json({
    success: true,
    message: tSuccess("emailAccount.accounts_retrieved"),
    data: result.data,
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
    data: account,
  });
});

/**
 * Create a new email account
 */
export const createNewEmailAccount = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { tSuccess } = createTranslationHelpers(language);

  const account = await createEmailAccount(req.body);

  res.status(201).json({
    success: true,
    message: tSuccess("emailAccount.account_created"),
    data: account,
  });
});

/**
 * Update an existing email account
 */
export const updateExistingEmailAccount = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const { tSuccess } = createTranslationHelpers(language);

    const { id } = req.params;
    const account = await updateEmailAccount(id, req.body);

    res.status(200).json({
      success: true,
      message: tSuccess("emailAccount.account_updated"),
      data: account,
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

    res.status(200).json({
      success: overallSuccess,
      message: overallSuccess
        ? tSuccess("emailAccount.connection_test_success")
        : tSuccess("emailAccount.connection_test_failed"),
      data: result,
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
