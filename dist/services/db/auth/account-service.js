import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, ConflictError, UnauthorizedError, } from "../../../middleware/appError.js";
//@ts-ignore
import bcrypt from "bcryptjs";
import crypto from "crypto";
// Return all accounts
async function getAllAccountsService() {
    return prisma.account.findMany({
        where: { deleted_at: null },
        include: {
            roles: true,
            sessions: true,
            device_sessions: true,
            login_logs: true,
            audit_logs: true,
        },
    });
}
// Return single account
async function getAccountService({ id, email, entity_type, entity_id, }) {
    // Make sure at least one identifier is provided
    if (!id && !email && !(entity_type && entity_id)) {
        throw new BadRequestError("No record specified. Provide id, email, or entity_type + entity_id.");
    }
    const whereConditions = [];
    if (id)
        whereConditions.push({ id });
    if (email)
        whereConditions.push({ email });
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
            roles: true,
            sessions: true,
            device_sessions: true,
            login_logs: true,
            audit_logs: true,
        },
    });
}
// Create new account
async function createAccountService(data) {
    const { email, password, entity_type, entity_id, provider = "local", ...rest } = data;
    // Validate required fields
    if (!email || !entity_type || !entity_id) {
        throw new BadRequestError("Email, entity_type, and entity_id are required.");
    }
    // Check if account with email already exists
    const existingAccount = await checkAccountExist({ email });
    if (existingAccount) {
        throw new ConflictError(`Account with email ${email} already exists.`);
    }
    // Check if account for this entity already exists
    const existingEntityAccount = await checkAccountExist({
        entity_type,
        entity_id,
    });
    if (existingEntityAccount) {
        throw new ConflictError(`Account for ${entity_type} with ID ${entity_id} already exists.`);
    }
    // Validate the entity exists
    await validateEntity(entity_type, entity_id);
    // Hash password if provided
    let hashedPassword;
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
            roles: true,
            sessions: true,
            device_sessions: true,
            login_logs: true,
            audit_logs: true,
        },
    });
}
// Update account
async function updateAccountService(id, data) {
    if (!id) {
        throw new BadRequestError("Account ID is required");
    }
    const recordExist = await checkAccountExist({ id });
    if (!recordExist) {
        throw new NotFoundError(`Account not found! Cannot update account with id ${id}.`);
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
            roles: true,
            sessions: true,
            device_sessions: true,
            login_logs: true,
            audit_logs: true,
        },
    });
}
// Delete accounts (soft delete)
async function deleteAccountsService(ids) {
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
async function checkAccountExist({ email, id, entity_type, entity_id, }) {
    if (!id && !email && !(entity_type && entity_id)) {
        return false;
    }
    const whereConditions = [];
    if (id)
        whereConditions.push({ id });
    if (email)
        whereConditions.push({ email });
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
async function authenticateAccountService({ email, password, }) {
    if (!email || !password) {
        throw new BadRequestError("Email and password are required.");
    }
    // Find account by email
    const account = await prisma.account.findFirst({
        where: {
            email,
            deleted_at: null,
            is_active: true,
        },
        include: {
            roles: true,
            sessions: true,
            device_sessions: true,
            login_logs: true,
            audit_logs: true,
        },
    });
    if (!account) {
        throw new UnauthorizedError("Invalid email or password.");
    }
    if (!account.password) {
        throw new UnauthorizedError("Account does not have a password set.");
    }
    // Verify password
    const isPasswordValid = await bcrypt.compare(password, account.password);
    if (!isPasswordValid) {
        throw new UnauthorizedError("Invalid email or password.");
    }
    // Update last login
    await prisma.account.update({
        where: { id: account.id },
        data: { last_login_at: new Date() },
    });
    return account;
}
// Generate password reset token
async function generatePasswordResetTokenService(email) {
    const account = await prisma.account.findFirst({
        where: {
            email,
            deleted_at: null,
            is_active: true,
        },
    });
    if (!account) {
        throw new NotFoundError("Account not found.");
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
async function resetPasswordService({ token, newPassword, }) {
    if (!token || !newPassword) {
        throw new BadRequestError("Token and new password are required.");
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
        throw new UnauthorizedError("Invalid or expired reset token.");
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
async function verifyEmailService(accountId) {
    const account = await checkAccountExist({ id: accountId });
    if (!account) {
        throw new NotFoundError("Account not found.");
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
async function validateEntity(entity_type, entity_id) {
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
async function getAccountByEntityService(entity_type, entity_id) {
    return getAccountService({ entity_type, entity_id });
}
// Create account for existing entity
async function createAccountForEntityService({ entity_type, entity_id, email, password, }) {
    return createAccountService({
        email,
        password,
        entity_type,
        entity_id,
        is_active: true,
        email_verified: false,
    });
}
export { getAllAccountsService, getAccountService, createAccountService, updateAccountService, deleteAccountsService, checkAccountExist, authenticateAccountService, generatePasswordResetTokenService, resetPasswordService, verifyEmailService, getAccountByEntityService, createAccountForEntityService, validateEntity, };
//# sourceMappingURL=account-service.js.map