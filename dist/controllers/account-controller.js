import expressAsyncHandler from "express-async-handler";
import { EntityType } from "@prisma/client";
import { getAllAccountsService, getAccountService, createAccountService, updateAccountService, deleteAccountsService, authenticateAccountService, generatePasswordResetTokenService, resetPasswordService, verifyEmailService, getAccountByEntityService, createAccountForEntityService, } from "../services/db/auth/account-service.js";
import { completeLoginFlowService, getActiveSessionsService, revokeSessionByDeviceService, revokeAllSessionsService, createAuditLogService, } from "../services/db/auth/session-service.js";
import { BadRequestError } from "../middleware/appError.js";
import { refreshTokens as refreshTokensService } from "../services/db/auth/token-service.js";
// Register new account
const registerAccount = expressAsyncHandler(async (req, res) => {
    const { email, password, entity_type, entity_id } = req.body;
    const account = await createAccountService({
        email,
        password,
        entity_type,
        entity_id,
    });
    // Log account creation
    await createAuditLogService({
        account_id: account.id,
        action: "ACCOUNT_CREATED",
        entity: "Account",
        entity_id: account.id,
        new_values: { email, entity_type, entity_id },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    res.status(201).json({
        success: true,
        message: "Account created successfully",
        data: {
            id: account.id,
            email: account.email,
            entity_type: account.entity_type,
            entity_id: account.entity_id,
            is_active: account.is_active,
            email_verified: account.email_verified,
            created_at: account.created_at,
        },
    });
});
// Login with account credentials
const loginAccount = expressAsyncHandler(async (req, res) => {
    const { email, password } = req.body;
    // Authenticate account
    const account = await authenticateAccountService({ email, password });
    // Complete login flow (create session, device session, login log, generate tokens)
    const loginData = await completeLoginFlowService(req, account.id);
    // Log successful login
    await createAuditLogService({
        account_id: account.id,
        action: "LOGIN_SUCCESS",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    // Set tokens as HTTP-only cookies
    res.cookie("accessToken", loginData.tokens.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: 15 * 60 * 1000, // 15 minutes
    });
    res.cookie("refreshToken", loginData.tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
    res.status(200).json({
        success: true,
        message: "Login successful",
        data: {
            account: {
                id: account.id,
                email: account.email,
                entity_type: account.entity_type,
                entity_id: account.entity_id,
                is_active: account.is_active,
                email_verified: account.email_verified,
            },
            permissions: [],
        },
    });
});
// Logout from current device
const logoutAccount = expressAsyncHandler(async (req, res) => {
    const account = req.account;
    const deviceId = req.headers["x-device-id"];
    if (!deviceId) {
        throw new BadRequestError("Device ID is required");
    }
    // Revoke current session
    await revokeSessionByDeviceService(account.id, deviceId);
    // Log logout
    await createAuditLogService({
        account_id: account.id,
        action: "LOGOUT_SUCCESS",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    // Clear cookies
    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");
    res.status(200).json({
        success: true,
        message: "Logged out successfully",
    });
});
// Refresh tokens
const refreshTokens = expressAsyncHandler(async (req, res) => {
    const refreshToken = req.cookies.refreshToken;
    if (!refreshToken) {
        res.status(401).json({
            success: false,
            message: "Refresh token not provided",
        });
        return;
    }
    try {
        // Refresh the tokens
        const newTokens = await refreshTokensService(refreshToken);
        // Set new tokens as HTTP-only cookies
        res.cookie("accessToken", newTokens.accessToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            maxAge: 15 * 60 * 1000, // 15 minutes
        });
        res.cookie("refreshToken", newTokens.refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
        });
        res.status(200).json({
            success: true,
            message: "Tokens refreshed successfully",
        });
    }
    catch (error) {
        // Clear invalid cookies
        res.clearCookie("accessToken");
        res.clearCookie("refreshToken");
        res.status(401).json({
            success: false,
            message: "Invalid or expired refresh token",
        });
    }
});
// Logout from all devices
const logoutAllDevices = expressAsyncHandler(async (req, res) => {
    const account = req.account;
    // Revoke all sessions
    await revokeAllSessionsService(account.id);
    // Log logout from all devices
    await createAuditLogService({
        account_id: account.id,
        action: "LOGOUT_ALL_DEVICES",
        entity: "Account",
        entity_id: account.id,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    // Clear cookies
    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");
    res.status(200).json({
        success: true,
        message: "Logged out from all devices successfully",
    });
});
// Get account profile
const getAccountProfile = expressAsyncHandler(async (req, res) => {
    const account = req.account;
    const profile = await getAccountService({ id: account.id });
    res.status(200).json({
        success: true,
        message: "Account profile retrieved successfully",
        data: profile,
    });
});
// Update account profile
const updateAccountProfile = expressAsyncHandler(async (req, res) => {
    const account = req.account;
    const updateData = req.body;
    const updatedAccount = await updateAccountService(account.id, updateData);
    // Log profile update
    await createAuditLogService({
        account_id: account.id,
        action: "ACCOUNT_UPDATED",
        entity: "Account",
        entity_id: account.id,
        new_values: updateData,
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    res.status(200).json({
        success: true,
        message: "Account profile updated successfully",
        data: updatedAccount,
    });
});
// Request password reset
const requestPasswordReset = expressAsyncHandler(async (req, res) => {
    const { email } = req.body;
    await generatePasswordResetTokenService(email);
    res.status(200).json({
        success: true,
        message: "If an account with this email exists, a password reset link has been sent",
    });
});
// Reset password
const resetPassword = expressAsyncHandler(async (req, res) => {
    const { token, new_password } = req.body;
    await resetPasswordService({ token, newPassword: new_password });
    res.status(200).json({
        success: true,
        message: "Password reset successfully",
    });
});
// Verify email
const verifyEmail = expressAsyncHandler(async (req, res) => {
    const { token } = req.body;
    await verifyEmailService(token);
    res.status(200).json({
        success: true,
        message: "Email verified successfully",
    });
});
// Get active sessions
const getActiveSessions = expressAsyncHandler(async (req, res) => {
    const account = req.account;
    const sessions = await getActiveSessionsService(account.id);
    res.status(200).json({
        success: true,
        message: "Active sessions retrieved successfully",
        data: sessions,
    });
});
// Create account for entity
const createAccountForEntity = expressAsyncHandler(async (req, res) => {
    const { entity_type, entity_id, email, password } = req.body;
    const account = await createAccountForEntityService({
        entity_type,
        entity_id,
        email,
        password,
    });
    // Log account creation
    await createAuditLogService({
        account_id: account.id,
        action: "ENTITY_ACCOUNT_CREATED",
        entity: "Account",
        entity_id: account.id,
        new_values: { entity_type, entity_id, email },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    res.status(201).json({
        success: true,
        message: "Entity account created successfully",
        data: account,
    });
});
// Get account by entity
const getAccountByEntity = expressAsyncHandler(async (req, res) => {
    const { entity_type, entity_id } = req.params;
    // Validate entity_type
    if (!Object.values(EntityType).includes(entity_type)) {
        throw new BadRequestError(`Invalid entity_type: ${entity_type}`);
    }
    const account = await getAccountByEntityService(entity_type, entity_id);
    res.status(200).json({
        success: true,
        message: "Account retrieved successfully",
        data: account,
    });
});
// Get all accounts (admin only)
const getAllAccounts = expressAsyncHandler(async (_req, res) => {
    const accounts = await getAllAccountsService();
    res.status(200).json({
        success: true,
        message: "Accounts retrieved successfully",
        data: accounts,
    });
});
// Delete accounts (admin only)
const deleteAccounts = expressAsyncHandler(async (req, res) => {
    const { account_ids } = req.body;
    const adminAccount = req.account;
    await deleteAccountsService(account_ids);
    // Log account deletion
    await createAuditLogService({
        account_id: adminAccount.id,
        action: "ACCOUNTS_DELETED",
        entity: "Account",
        entity_id: "bulk",
        new_values: { deleted_account_ids: account_ids },
        ip_address: req.ip,
        user_agent: req.get("User-Agent"),
    });
    res.status(200).json({
        success: true,
        message: "Accounts deleted successfully",
    });
});
export { registerAccount, loginAccount, logoutAccount, refreshTokens, logoutAllDevices, getAccountProfile, updateAccountProfile, requestPasswordReset, resetPassword, verifyEmail, getActiveSessions, createAccountForEntity, getAccountByEntity, getAllAccounts, deleteAccounts, };
//# sourceMappingURL=account-controller.js.map