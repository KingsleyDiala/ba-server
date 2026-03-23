import { jest } from "@jest/globals";
import { EntityType } from "@prisma/client";

// Mock bcrypt
jest.unstable_mockModule("bcryptjs", () => ({
  __esModule: true,
  default: {
    hash: jest.fn(),
    compare: jest.fn(),
  },
}));

// Mock crypto
jest.unstable_mockModule("crypto", () => ({
  __esModule: true,
  default: {
    randomBytes: jest.fn(),
  },
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    account: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
    },
    student: {
      findFirst: jest.fn(),
    },
    drivingInstructor: {
      findFirst: jest.fn(),
    },
    role: {
      findUnique: jest.fn(),
    },
    accountRole: {
      create: jest.fn(),
    },
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => {
  const messages = {
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
      notFound: (entity: string) => `${entity} not found`,
      idRequired: (entity: string) => `${entity} ID is required`,
      fieldsRequired: (fields: string) => `${fields} are required`,
      alreadyExists: (entity: string) => `${entity} already exists`,
    },
    auth: {
      accountNotFound: () => "Account not found",
      accountDeactivated: () => "Account deactivated",
      noPasswordSet: () => "Account does not have a password set.",
      invalidCredentials: () => "Invalid email or password",
      tokenInvalid: () => "Invalid or expired reset token.",
      accountAlreadyExists: () => "Account already exists",
      invalidVerificationToken: () => "Invalid verification token",
      emailAlreadyVerified: () => "Email already verified",
      invalidSetupToken: () => "Invalid setup token",
      passwordAlreadySet: () => "Password already set",
      currentPasswordIncorrect: () => "Current password incorrect",
      passwordMustBeDifferent: () => "Password must be different",
    },
    role: {
      cannotDeleteOwnAccount: () => "Cannot delete own account",
      cannotDeleteSuperAdmin: () => "Cannot delete SUPER_ADMIN accounts",
    },
  };
  return { __esModule: true, serviceMessages: messages, createServiceMessages: () => messages };
});

// Mock deletion service
jest.unstable_mockModule("../../../../../src/services/db/retention/deletion-service.js", () => ({
  __esModule: true,
  logExistingSoftDeletionMany: jest.fn().mockResolvedValue(undefined),
}));

// Mock RBAC constants
jest.unstable_mockModule("../../../../../src/constants/rbac.js", () => ({
  __esModule: true,
  ROLES: { SUPER_ADMIN: "SUPER_ADMIN", ADMIN: "ADMIN", STUDENT: "STUDENT" },
}));

// Import modules after mocking
const bcrypt = (await import("bcryptjs")).default as any;
const crypto = (await import("crypto")).default as any;
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  getAllAccountsService,
  getAccountService,
  createAccountService,
  updateAccountService,
  deleteAccountsService,
  checkAccountExist,
  authenticateAccountService,
  generatePasswordResetTokenService,
  resetPasswordService,
  verifyEmailService,
  getAccountByEntityService,
  createAccountForEntityService,
  validateEntity,
} = await import("../../../../../src/services/db/auth/account-service.js");

const { BadRequestError, NotFoundError, ConflictError, UnauthorizedError } =
  await import("../../../../../src/middleware/appError.js");

describe("Account Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllAccountsService", () => {
    it("should return all active accounts with relations", async () => {
      const mockAccounts = [
        {
          id: "1",
          email: "test1@example.com",
          entity_type: "USER",
          entity_id: "user1",
          deleted_at: null,
          account_roles: [],
          sessions: [],
          device_sessions: [],
          login_logs: [],
          audit_logs: [],
        },
        {
          id: "2",
          email: "test2@example.com",
          entity_type: "STUDENT",
          entity_id: "student1",
          deleted_at: null,
          account_roles: [],
          sessions: [],
          device_sessions: [],
          login_logs: [],
          audit_logs: [],
        },
      ];

      prisma.account.findMany.mockResolvedValue(mockAccounts);

      const result = await getAllAccountsService();

      expect(prisma.account.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: {
          account_roles: true,
          sessions: true,
          device_sessions: true,
          login_logs: true,
          audit_logs: true,
        },
      });
      expect(result).toEqual(mockAccounts);
    });
  });

  describe("getAccountService", () => {
    const mockAccount = {
      id: "1",
      email: "test@example.com",
      entity_type: "USER",
      entity_id: "user1",
      deleted_at: null,
      account_roles: [],
      sessions: [],
      device_sessions: [],
      login_logs: [],
      audit_logs: [],
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
    });

    it("should throw BadRequestError if no identifier is provided", async () => {
      await expect(getAccountService({})).rejects.toThrow(BadRequestError);
      await expect(getAccountService({})).rejects.toThrow(
        "No record specified. Provide id, email, or entity_type + entity_id."
      );
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(getAccountService({ id: "nonexistent" })).rejects.toThrow(NotFoundError);
      await expect(getAccountService({ id: "nonexistent" })).rejects.toThrow("Account not found");
    });

    it("should return account by id", async () => {
      const result = await getAccountService({ id: "1" });

      expect(prisma.account.findFirst).toHaveBeenCalledTimes(2); // Once for checkAccountExist, once for actual query
      expect(result).toEqual(mockAccount);
    });

    it("should return account by email", async () => {
      const result = await getAccountService({ email: "test@example.com" });

      expect(prisma.account.findFirst).toHaveBeenCalledTimes(2);
      expect(result).toEqual(mockAccount);
    });

    it("should return account by entity_type and entity_id", async () => {
      const result = await getAccountService({
        entity_type: EntityType.USER,
        entity_id: "user1",
      });

      expect(prisma.account.findFirst).toHaveBeenCalledTimes(2);
      expect(result).toEqual(mockAccount);
    });
  });

  describe("createAccountService", () => {
    const mockCreatedAccount = {
      id: "new-account-id",
      email: "new@example.com",
      entity_type: "USER",
      entity_id: "user1",
      roles: [],
      sessions: [],
      device_sessions: [],
      login_logs: [],
      audit_logs: [],
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(null); // Default: no existing account
      prisma.user.findFirst.mockResolvedValue({ id: "user1" }); // Entity exists by default
      prisma.student.findFirst.mockResolvedValue({ id: "student1" });
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor1" });
      prisma.account.create.mockResolvedValue(mockCreatedAccount);
      bcrypt.hash.mockResolvedValue("hashed_password");
    });

    it("should throw BadRequestError if required fields are missing", async () => {
      await expect(
        createAccountService({
          email: "",
          entity_type: EntityType.USER,
          entity_id: "user1",
        })
      ).rejects.toThrow(BadRequestError);

      await expect(
        createAccountService({
          email: "test@example.com",
          entity_type: undefined as any,
          entity_id: "user1",
        })
      ).rejects.toThrow(BadRequestError);

      await expect(
        createAccountService({
          email: "test@example.com",
          entity_type: EntityType.USER,
          entity_id: "",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw ConflictError if account with email already exists", async () => {
      // Reset mock and set up specific behavior for this test
      prisma.account.findFirst.mockReset();
      prisma.account.findFirst.mockResolvedValueOnce({ id: "existing-account" }); // First call for email check

      await expect(
        createAccountService({
          email: "existing@example.com",
          entity_type: EntityType.USER,
          entity_id: "user1",
        })
      ).rejects.toThrow(ConflictError);
    });

    it("should throw ConflictError if account for entity already exists", async () => {
      // Reset mock and set up specific behavior for this test
      prisma.account.findFirst.mockReset();
      prisma.account.findFirst
        .mockResolvedValueOnce(null) // First call for email check
        .mockResolvedValueOnce({ id: "existing-entity-account" }); // Second call for entity check

      await expect(
        createAccountService({
          email: "new@example.com",
          entity_type: EntityType.USER,
          entity_id: "user1",
        })
      ).rejects.toThrow(ConflictError);
    });

    it("should throw NotFoundError if entity does not exist", async () => {
      // Reset mock and set up specific behavior for this test
      prisma.account.findFirst.mockReset();
      prisma.user.findFirst.mockReset();

      // Mock checkAccountExist calls to pass (no conflicts)
      prisma.account.findFirst
        .mockResolvedValueOnce(null) // Email check passes
        .mockResolvedValueOnce(null); // Entity check passes

      // Mock validateEntity to fail
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        createAccountService({
          email: "new@example.com",
          entity_type: EntityType.USER,
          entity_id: "nonexistent-user",
        })
      ).rejects.toThrow(NotFoundError);
    });
    it("should create account successfully with password", async () => {
      const result = await createAccountService({
        email: "new@example.com",
        password: "password123",
        entity_type: EntityType.USER,
        entity_id: "user1",
      });

      expect(bcrypt.hash).toHaveBeenCalledWith("password123", 12);
      expect(prisma.account.create).toHaveBeenCalledWith({
        data: {
          email: "new@example.com",
          password: "hashed_password",
          entity_type: EntityType.USER,
          entity_id: "user1",
          provider: "local",
        },
        include: {
          account_roles: true,
          sessions: true,
          device_sessions: true,
          login_logs: true,
          audit_logs: true,
        },
      });
      expect(result).toEqual(mockCreatedAccount);
    });

    it("should create account successfully without password", async () => {
      const result = await createAccountService({
        email: "new@example.com",
        entity_type: EntityType.USER,
        entity_id: "user1",
      });

      expect(bcrypt.hash).not.toHaveBeenCalled();
      expect(prisma.account.create).toHaveBeenCalledWith({
        data: {
          email: "new@example.com",
          password: undefined,
          entity_type: EntityType.USER,
          entity_id: "user1",
          provider: "local",
        },
        include: {
          account_roles: true,
          sessions: true,
          device_sessions: true,
          login_logs: true,
          audit_logs: true,
        },
      });
      expect(result).toEqual(mockCreatedAccount);
    });
  });

  describe("updateAccountService", () => {
    const mockUpdatedAccount = {
      id: "account-id",
      email: "updated@example.com",
      roles: [],
      sessions: [],
      device_sessions: [],
      login_logs: [],
      audit_logs: [],
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-id" }); // Account exists
      prisma.account.update.mockResolvedValue(mockUpdatedAccount);
      bcrypt.hash.mockResolvedValue("new_hashed_password");
    });

    it("should throw BadRequestError if no ID is provided", async () => {
      await expect(updateAccountService("", {})).rejects.toThrow(BadRequestError);
      await expect(updateAccountService("", {})).rejects.toThrow("Account ID is required");
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(updateAccountService("nonexistent", {})).rejects.toThrow(NotFoundError);
    });

    it("should update account without password", async () => {
      const updateData = { email: "updated@example.com" };

      const result = await updateAccountService("account-id", updateData);

      expect(bcrypt.hash).not.toHaveBeenCalled();
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-id" },
        data: updateData,
        include: {
          account_roles: true,
          sessions: true,
          device_sessions: true,
          login_logs: true,
          audit_logs: true,
        },
      });
      expect(result).toEqual(mockUpdatedAccount);
    });

    it("should update account with hashed password", async () => {
      const updateData = { email: "updated@example.com", password: "newpassword" };

      const result = await updateAccountService("account-id", updateData);

      expect(bcrypt.hash).toHaveBeenCalledWith("newpassword", 12);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-id" },
        data: { email: "updated@example.com", password: "new_hashed_password" },
        include: {
          account_roles: true,
          sessions: true,
          device_sessions: true,
          login_logs: true,
          audit_logs: true,
        },
      });
      expect(result).toEqual(mockUpdatedAccount);
    });
  });

  describe("deleteAccountsService", () => {
    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" }); // Account exists
      prisma.account.findMany.mockResolvedValue([]); // No SUPER_ADMIN accounts
      prisma.account.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should throw NotFoundError if any account does not exist", async () => {
      prisma.account.findFirst
        .mockResolvedValueOnce({ id: "account-1" }) // First account exists
        .mockResolvedValueOnce(null); // Second account doesn't exist

      await expect(
        deleteAccountsService(["account-1", "nonexistent"], "admin-account", "en")
      ).rejects.toThrow(NotFoundError);
    });

    it("should soft delete all provided accounts", async () => {
      const result = await deleteAccountsService(["account-1", "account-2"], "admin-account", "en");

      expect(prisma.account.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["account-1", "account-2"] }, deleted_at: null },
        data: {
          deleted_at: expect.any(Date),
          is_active: false,
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("checkAccountExist", () => {
    it("should return false if no identifier is provided", async () => {
      const result = await checkAccountExist({});
      expect(result).toBe(false);
    });

    it("should return true if account exists by id", async () => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await checkAccountExist({ id: "account-1" });

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ id: "account-1" }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should return false if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const result = await checkAccountExist({ id: "nonexistent" });
      expect(result).toBe(false);
    });

    it("should check by email", async () => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await checkAccountExist({ email: "test@example.com" });

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: "test@example.com" }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should check by entity_type and entity_id", async () => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await checkAccountExist({
        entity_type: EntityType.USER,
        entity_id: "user-1",
      });

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ AND: [{ entity_type: EntityType.USER }, { entity_id: "user-1" }] }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("authenticateAccountService", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      password: "hashed_password",
      is_active: true,
      roles: [],
      sessions: [],
      device_sessions: [],
      login_logs: [],
      audit_logs: [],
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue(mockAccount);
      bcrypt.compare.mockResolvedValue(true);
    });

    it("should throw BadRequestError if email or password is missing", async () => {
      await expect(authenticateAccountService({ email: "", password: "password" })).rejects.toThrow(
        BadRequestError
      );
      await expect(
        authenticateAccountService({ email: "test@example.com", password: "" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw UnauthorizedError if account is not found", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        authenticateAccountService({ email: "test@example.com", password: "password" })
      ).rejects.toThrow(UnauthorizedError);
      await expect(
        authenticateAccountService({ email: "test@example.com", password: "password" })
      ).rejects.toThrow("Account not found");
    });

    it("should throw UnauthorizedError if account is inactive", async () => {
      prisma.account.findFirst.mockResolvedValue({ ...mockAccount, is_active: false });

      await expect(
        authenticateAccountService({ email: "test@example.com", password: "password" })
      ).rejects.toThrow(UnauthorizedError);
      await expect(
        authenticateAccountService({ email: "test@example.com", password: "password" })
      ).rejects.toThrow("Account deactivated");
    });

    it("should throw UnauthorizedError if account has no password", async () => {
      prisma.account.findFirst.mockResolvedValue({ ...mockAccount, password: null });

      await expect(
        authenticateAccountService({ email: "test@example.com", password: "password" })
      ).rejects.toThrow(UnauthorizedError);
      await expect(
        authenticateAccountService({ email: "test@example.com", password: "password" })
      ).rejects.toThrow("Account does not have a password set.");
    });

    it("should throw UnauthorizedError if password is invalid", async () => {
      bcrypt.compare.mockResolvedValue(false);

      await expect(
        authenticateAccountService({ email: "test@example.com", password: "wrongpassword" })
      ).rejects.toThrow(UnauthorizedError);
      await expect(
        authenticateAccountService({ email: "test@example.com", password: "wrongpassword" })
      ).rejects.toThrow("Invalid email or password");
    });

    it("should authenticate successfully and update last login", async () => {
      const result = await authenticateAccountService({
        email: "test@example.com",
        password: "password",
      });

      expect(bcrypt.compare).toHaveBeenCalledWith("password", "hashed_password");
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: { last_login_at: expect.any(Date) },
      });
      expect(result).toEqual(mockAccount);
    });
  });

  describe("generatePasswordResetTokenService", () => {
    const mockAccount = { id: "account-1", email: "test@example.com" };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue(mockAccount);
      crypto.randomBytes.mockReturnValue({
        toString: jest.fn().mockReturnValue("reset_token_123"),
      });
    });

    it("should throw NotFoundError if account is not found", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(generatePasswordResetTokenService("nonexistent@example.com")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should generate reset token and save to database", async () => {
      const result = await generatePasswordResetTokenService("test@example.com");

      expect(crypto.randomBytes).toHaveBeenCalledWith(32);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          password_reset_token: "reset_token_123",
          password_reset_expires: expect.any(Date),
        },
      });
      expect(result).toBe("reset_token_123");
    });
  });

  describe("resetPasswordService", () => {
    const mockAccount = { id: "account-1", password_reset_token: "valid_token" };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue(mockAccount);
      bcrypt.hash.mockResolvedValue("new_hashed_password");
    });

    it("should throw BadRequestError if token or password is missing", async () => {
      await expect(resetPasswordService({ token: "", newPassword: "password" })).rejects.toThrow(
        BadRequestError
      );
      await expect(resetPasswordService({ token: "token", newPassword: "" })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw UnauthorizedError if token is invalid or expired", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        resetPasswordService({ token: "invalid_token", newPassword: "newpassword" })
      ).rejects.toThrow(UnauthorizedError);
      await expect(
        resetPasswordService({ token: "invalid_token", newPassword: "newpassword" })
      ).rejects.toThrow("Invalid or expired reset token.");
    });

    it("should reset password successfully", async () => {
      const result = await resetPasswordService({
        token: "valid_token",
        newPassword: "newpassword",
      });

      expect(bcrypt.hash).toHaveBeenCalledWith("newpassword", 12);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          password: "new_hashed_password",
          password_reset_token: null,
          password_reset_expires: null,
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("verifyEmailService", () => {
    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" }); // Account exists
      prisma.account.update.mockResolvedValue({ id: "account-1" });
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(verifyEmailService("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should verify email successfully", async () => {
      const result = await verifyEmailService("account-1");

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          email_verified: true,
          email_verified_at: expect.any(Date),
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("validateEntity", () => {
    it("should validate USER entity successfully", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      await expect(validateEntity(EntityType.USER, "user-1")).resolves.not.toThrow();
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: "user-1", deleted_at: null },
      });
    });

    it("should validate STUDENT entity successfully", async () => {
      prisma.student.findFirst.mockResolvedValue({ id: "student-1" });

      await expect(validateEntity(EntityType.STUDENT, "student-1")).resolves.not.toThrow();
      expect(prisma.student.findFirst).toHaveBeenCalledWith({
        where: { id: "student-1", deleted_at: null },
      });
    });

    it("should validate INSTRUCTOR entity successfully", async () => {
      prisma.drivingInstructor.findFirst.mockResolvedValue({ id: "instructor-1" });

      await expect(validateEntity(EntityType.INSTRUCTOR, "instructor-1")).resolves.not.toThrow();
      expect(prisma.drivingInstructor.findFirst).toHaveBeenCalledWith({
        where: { id: "instructor-1", deleted_at: null },
      });
    });

    it("should throw BadRequestError for invalid entity type", async () => {
      await expect(validateEntity("INVALID" as EntityType, "entity-1")).rejects.toThrow(
        BadRequestError
      );
      await expect(validateEntity("INVALID" as EntityType, "entity-1")).rejects.toThrow(
        "Invalid entity type: INVALID"
      );
    });

    it("should throw NotFoundError if USER entity does not exist", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(validateEntity(EntityType.USER, "nonexistent")).rejects.toThrow(NotFoundError);
      await expect(validateEntity(EntityType.USER, "nonexistent")).rejects.toThrow(
        "USER with ID nonexistent not found."
      );
    });

    it("should throw NotFoundError if STUDENT entity does not exist", async () => {
      prisma.student.findFirst.mockResolvedValue(null);

      await expect(validateEntity(EntityType.STUDENT, "nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw NotFoundError if INSTRUCTOR entity does not exist", async () => {
      prisma.drivingInstructor.findFirst.mockResolvedValue(null);

      await expect(validateEntity(EntityType.INSTRUCTOR, "nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("getAccountByEntityService", () => {
    it("should delegate to getAccountService", async () => {
      const mockAccount = { id: "account-1", entity_type: "USER", entity_id: "user-1" };
      prisma.account.findFirst.mockResolvedValue(mockAccount);

      const result = await getAccountByEntityService(EntityType.USER, "user-1");

      expect(result).toEqual(mockAccount);
    });
  });

  describe("createAccountForEntityService", () => {
    it("should delegate to createAccountService with default values", async () => {
      const mockAccount = { id: "account-1", entity_type: "USER", entity_id: "user-1" };

      // Mock for checkAccountExist calls
      prisma.account.findFirst.mockResolvedValue(null);
      // Mock for validateEntity
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });
      // Mock for create
      prisma.account.create.mockResolvedValue(mockAccount);
      bcrypt.hash.mockResolvedValue("hashed_password");

      const result = await createAccountForEntityService({
        entity_type: EntityType.USER,
        entity_id: "user-1",
        email: "test@example.com",
        password: "password",
      });

      expect(prisma.account.create).toHaveBeenCalledWith({
        data: {
          email: "test@example.com",
          password: "hashed_password",
          entity_type: EntityType.USER,
          entity_id: "user-1",
          provider: "local",
          is_active: true,
          email_verified: false,
        },
        include: {
          account_roles: true,
          sessions: true,
          device_sessions: true,
          login_logs: true,
          audit_logs: true,
        },
      });
      expect(result).toEqual(mockAccount);
    });
  });

  // =============================================================
  // STUDENT ONBOARDING TESTS
  // =============================================================

  describe("createStudentAccountService", () => {
    const mockCreatedAccount = {
      id: "new-student-account-id",
      email: "student@example.com",
      password: null,
      entity_type: "STUDENT",
      entity_id: "student-1",
      is_active: true,
      email_verified: false,
      email_verification_token: expect.any(String),
      email_verification_expires: expect.any(Date),
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(null); // No existing account
      prisma.student.findFirst.mockResolvedValue({ id: "student-1" }); // Student exists
      prisma.account.create.mockResolvedValue(mockCreatedAccount);
      crypto.randomBytes.mockReturnValue({
        toString: jest.fn().mockReturnValue("verification_token_123"),
      });
    });

    it("should throw BadRequestError if email is missing", async () => {
      const { createStudentAccountService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        createStudentAccountService({ email: "", entityId: "student-1" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if entityId is missing", async () => {
      const { createStudentAccountService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        createStudentAccountService({ email: "student@example.com", entityId: "" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw ConflictError if account with email already exists", async () => {
      prisma.account.findFirst.mockResolvedValueOnce({ id: "existing-account" });

      const { createStudentAccountService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        createStudentAccountService({
          email: "existing@example.com",
          entityId: "student-1",
        })
      ).rejects.toThrow(ConflictError);
    });

    it("should throw ConflictError if account for entity already exists", async () => {
      prisma.account.findFirst
        .mockResolvedValueOnce(null) // Email check passes
        .mockResolvedValueOnce({ id: "existing-entity-account" }); // Entity check fails

      const { createStudentAccountService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        createStudentAccountService({
          email: "new@example.com",
          entityId: "student-1",
        })
      ).rejects.toThrow(ConflictError);
    });

    it("should create student account without password and with verification token", async () => {
      prisma.role.findUnique.mockResolvedValue({ id: "role-student", name: "STUDENT" });
      prisma.accountRole.create.mockResolvedValue({
        account_id: "new-student-account-id",
        role_id: "role-student",
      });

      const { createStudentAccountService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await createStudentAccountService({
        email: "student@example.com",
        entityId: "student-1",
      });

      expect(bcrypt.hash).not.toHaveBeenCalled(); // No password hashing
      expect(crypto.randomBytes).toHaveBeenCalledWith(32); // Token generation
      expect(prisma.account.create).toHaveBeenCalledWith({
        data: {
          email: "student@example.com",
          password: null,
          entity_type: "STUDENT",
          entity_id: "student-1",
          provider: "local",
          is_active: true,
          email_verified: false,
          email_verification_token: "verification_token_123",
          email_verification_expires: expect.any(Date),
        },
      });
      expect(result.account).toEqual(mockCreatedAccount);
      expect(result.verificationToken).toBe("verification_token_123");
    });
  });

  describe("verifyEmailWithTokenService", () => {
    const mockAccount = {
      id: "account-1",
      email: "student@example.com",
      email_verified: false,
      email_verification_token: "valid_token",
      email_verification_expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // Still valid
    };

    const mockUpdatedAccount = {
      ...mockAccount,
      email_verified: true,
      email_verified_at: new Date(),
      email_verification_token: null,
      email_verification_expires: null,
      initial_setup_token: "setup_token_123",
      initial_setup_expires: expect.any(Date),
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue(mockUpdatedAccount);
      crypto.randomBytes.mockReturnValue({
        toString: jest.fn().mockReturnValue("setup_token_123"),
      });
    });

    it("should throw BadRequestError if token is missing", async () => {
      const { verifyEmailWithTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(verifyEmailWithTokenService("")).rejects.toThrow(BadRequestError);
    });

    it("should throw UnauthorizedError if token is invalid or expired", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { verifyEmailWithTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(verifyEmailWithTokenService("invalid_token")).rejects.toThrow(UnauthorizedError);
    });

    it("should throw BadRequestError if email is already verified", async () => {
      prisma.account.findFirst.mockResolvedValue({
        ...mockAccount,
        email_verified: true,
      });

      const { verifyEmailWithTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(verifyEmailWithTokenService("valid_token")).rejects.toThrow(BadRequestError);
    });

    it("should verify email and generate setup token", async () => {
      const { verifyEmailWithTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await verifyEmailWithTokenService("valid_token");

      expect(crypto.randomBytes).toHaveBeenCalledWith(32);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          email_verified: true,
          email_verified_at: expect.any(Date),
          email_verification_token: null,
          email_verification_expires: null,
          initial_setup_token: "setup_token_123",
          initial_setup_expires: expect.any(Date),
        },
      });
      expect(result.account).toEqual(mockUpdatedAccount);
      expect(result.initialSetupToken).toBe("setup_token_123");
    });
  });

  describe("setInitialPasswordService", () => {
    const mockAccount = {
      id: "account-1",
      email: "student@example.com",
      password: null, // No password set
      initial_setup_token: "valid_setup_token",
      initial_setup_expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // Still valid
    };

    const mockUpdatedAccount = {
      ...mockAccount,
      password: "hashed_password",
      initial_setup_token: null,
      initial_setup_expires: null,
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue(mockUpdatedAccount);
      bcrypt.hash.mockResolvedValue("hashed_password");
    });

    it("should throw BadRequestError if token is missing", async () => {
      const { setInitialPasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        setInitialPasswordService({ token: "", password: "newpassword" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if password is missing", async () => {
      const { setInitialPasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        setInitialPasswordService({ token: "valid_token", password: "" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw UnauthorizedError if token is invalid or expired", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { setInitialPasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        setInitialPasswordService({ token: "invalid_token", password: "newpassword" })
      ).rejects.toThrow(UnauthorizedError);
    });

    it("should throw BadRequestError if password is already set", async () => {
      prisma.account.findFirst.mockResolvedValue({
        ...mockAccount,
        password: "existing_password", // Password already set
      });

      const { setInitialPasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        setInitialPasswordService({ token: "valid_token", password: "newpassword" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should set initial password and clear setup token", async () => {
      const { setInitialPasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await setInitialPasswordService({
        token: "valid_setup_token",
        password: "newpassword123",
      });

      expect(bcrypt.hash).toHaveBeenCalledWith("newpassword123", 12);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          password: "hashed_password",
          initial_setup_token: null,
          initial_setup_expires: null,
        },
      });
      expect(result).toEqual(mockUpdatedAccount);
    });
  });

  describe("resendVerificationTokenService", () => {
    const mockAccount = {
      id: "account-1",
      email: "student@example.com",
      email_verified: false,
      is_active: true,
    };

    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue(mockAccount);
      crypto.randomBytes.mockReturnValue({
        toString: jest.fn().mockReturnValue("new_verification_token"),
      });
    });

    it("should return null if email is not provided (prevent enumeration)", async () => {
      const { resendVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await resendVerificationTokenService("");
      expect(result).toBeNull();
    });

    it("should return null if account not found (prevent enumeration)", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { resendVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await resendVerificationTokenService("nonexistent@example.com");
      expect(result).toBeNull();
    });

    it("should return null if email is already verified", async () => {
      prisma.account.findFirst.mockResolvedValue({
        ...mockAccount,
        email_verified: true,
      });

      const { resendVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await resendVerificationTokenService("student@example.com");
      expect(result).toBeNull();
    });

    it("should generate new verification token for valid account", async () => {
      const { resendVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await resendVerificationTokenService("student@example.com");

      expect(crypto.randomBytes).toHaveBeenCalledWith(32);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          email_verification_token: "new_verification_token",
          email_verification_expires: expect.any(Date),
        },
      });
      expect(result).toBe("new_verification_token");
    });
  });

  // =============================================================
  // CHANGE PASSWORD TESTS
  // =============================================================

  describe("changePasswordService", () => {
    const mockAccount = {
      id: "account-1",
      email: "test@example.com",
      password: "old_hashed_password",
      is_active: true,
      account_roles: [],
      sessions: [],
      device_sessions: [],
      login_logs: [],
      audit_logs: [],
    };

    beforeEach(() => {
      prisma.account.findUnique.mockResolvedValue(mockAccount);
      prisma.account.update.mockResolvedValue({
        ...mockAccount,
        password: "new_hashed_password",
      });
      bcrypt.compare.mockResolvedValue(true);
      bcrypt.hash.mockResolvedValue("new_hashed_password");
    });

    it("should throw BadRequestError if accountId is missing", async () => {
      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "",
          currentPassword: "oldpassword",
          newPassword: "newpassword",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if currentPassword is missing", async () => {
      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "account-1",
          currentPassword: "",
          newPassword: "newpassword",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if newPassword is missing", async () => {
      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "account-1",
          currentPassword: "oldpassword",
          newPassword: "",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findUnique.mockResolvedValue(null);

      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "nonexistent",
          currentPassword: "oldpassword",
          newPassword: "newpassword",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw error if account is inactive", async () => {
      prisma.account.findUnique.mockResolvedValue({
        ...mockAccount,
        is_active: false,
      });

      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "account-1",
          currentPassword: "oldpassword",
          newPassword: "newpassword",
        })
      ).rejects.toThrow();
    });

    it("should throw UnauthorizedError if account has no password set", async () => {
      prisma.account.findUnique.mockResolvedValue({
        ...mockAccount,
        password: null,
      });

      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "account-1",
          currentPassword: "oldpassword",
          newPassword: "newpassword",
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it("should throw UnauthorizedError if current password is incorrect", async () => {
      bcrypt.compare.mockResolvedValue(false);

      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "account-1",
          currentPassword: "wrongpassword",
          newPassword: "newpassword",
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it("should throw BadRequestError if new password is same as current", async () => {
      bcrypt.compare
        .mockResolvedValueOnce(true) // currentPassword verification passes
        .mockResolvedValueOnce(true); // newPassword is same as current

      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        changePasswordService({
          accountId: "account-1",
          currentPassword: "samepassword",
          newPassword: "samepassword",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should change password successfully", async () => {
      bcrypt.compare
        .mockResolvedValueOnce(true) // currentPassword verification passes
        .mockResolvedValueOnce(false); // newPassword is different

      const { changePasswordService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await changePasswordService({
        accountId: "account-1",
        currentPassword: "oldpassword",
        newPassword: "newpassword",
      });

      expect(bcrypt.hash).toHaveBeenCalledWith("newpassword", 12);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: { password: "new_hashed_password" },
        include: expect.any(Object),
      });
      expect(result).toBeDefined();
    });
  });

  // =============================================================
  // PUSH TOKEN MANAGEMENT TESTS
  // =============================================================

  describe("updatePushTokenService", () => {
    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" }); // Account exists
      prisma.account.update.mockResolvedValue({
        id: "account-1",
        push_token: "expo-push-token-123",
        push_token_platform: "ios",
        push_token_updated_at: new Date(),
      });
    });

    it("should throw BadRequestError if accountId is missing", async () => {
      const { updatePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        updatePushTokenService({
          accountId: "",
          pushToken: "token-123",
          platform: "ios",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { updatePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        updatePushTokenService({
          accountId: "nonexistent",
          pushToken: "token-123",
          platform: "ios",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should update push token successfully", async () => {
      const { updatePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await updatePushTokenService({
        accountId: "account-1",
        pushToken: "expo-push-token-123",
        platform: "ios",
      });

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          push_token: "expo-push-token-123",
          push_token_platform: "ios",
          push_token_updated_at: expect.any(Date),
        },
        select: {
          id: true,
          push_token: true,
          push_token_platform: true,
          push_token_updated_at: true,
        },
      });
      expect(result).toBeDefined();
    });

    it("should update push token to null (remove token)", async () => {
      prisma.account.update.mockResolvedValue({
        id: "account-1",
        push_token: null,
        push_token_platform: null,
        push_token_updated_at: new Date(),
      });

      const { updatePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await updatePushTokenService({
        accountId: "account-1",
        pushToken: null,
        platform: undefined,
      });

      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          push_token: null,
          push_token_platform: null,
          push_token_updated_at: expect.any(Date),
        },
        select: expect.any(Object),
      });
      expect(result).toBeDefined();
    });
  });

  describe("getAccountsWithPushTokensService", () => {
    beforeEach(() => {
      // Mock pushToken table
      (prisma as any).pushToken = {
        findMany: jest.fn(),
      };
      prisma.account.findMany.mockResolvedValue([]);
    });

    it("should return empty array if no accountIds provided", async () => {
      const { getAccountsWithPushTokensService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountsWithPushTokensService([]);
      expect(result).toEqual([]);
    });

    it("should return accounts with push tokens from both new and legacy sources", async () => {
      (prisma as any).pushToken.findMany.mockResolvedValue([
        { account_id: "account-1", token: "token-1", platform: "ios" },
        { account_id: "account-1", token: "token-2", platform: "android" },
        { account_id: "account-2", token: "token-3", platform: "ios" },
      ]);

      prisma.account.findMany.mockResolvedValue([
        {
          id: "account-3",
          push_token: "legacy-token",
          push_token_platform: "web",
        },
      ]);

      const { getAccountsWithPushTokensService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountsWithPushTokensService([
        "account-1",
        "account-2",
        "account-3",
      ]);

      expect(result).toContainEqual({
        id: "account-1",
        tokens: [
          { token: "token-1", platform: "ios" },
          { token: "token-2", platform: "android" },
        ],
      });
      expect(result).toContainEqual({
        id: "account-2",
        tokens: [{ token: "token-3", platform: "ios" }],
      });
      expect(result).toContainEqual({
        id: "account-3",
        tokens: [{ token: "legacy-token", platform: "web" }],
      });
    });
  });

  describe("registerPushTokenService", () => {
    beforeEach(() => {
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" }); // Account exists
      (prisma as any).pushToken = {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        upsert: jest.fn().mockResolvedValue({
          id: "push-token-1",
          account_id: "account-1",
          token: "ExponentPushToken[abc123]",
          platform: "ios",
          device_id: "device-1",
          is_active: true,
        }),
      };
      prisma.account.update.mockResolvedValue({ id: "account-1" });
    });

    it("should throw BadRequestError if accountId is missing", async () => {
      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        registerPushTokenService({
          accountId: "",
          token: "ExponentPushToken[abc123]",
          platform: "ios",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if token is missing", async () => {
      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        registerPushTokenService({
          accountId: "account-1",
          token: "",
          platform: "ios",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError for invalid token format", async () => {
      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        registerPushTokenService({
          accountId: "account-1",
          token: "not-a-valid-token",
          platform: "ios",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if token exceeds max length", async () => {
      const longToken = "ExponentPushToken[" + "a".repeat(250) + "]";

      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        registerPushTokenService({
          accountId: "account-1",
          token: longToken,
          platform: "ios",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        registerPushTokenService({
          accountId: "nonexistent",
          token: "ExponentPushToken[abc123]",
          platform: "ios",
        })
      ).rejects.toThrow(NotFoundError);
    });

    it("should register push token successfully", async () => {
      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await registerPushTokenService({
        accountId: "account-1",
        token: "ExponentPushToken[abc123]",
        platform: "ios",
        deviceId: "device-1",
      });

      expect((prisma as any).pushToken.upsert).toHaveBeenCalled();
      expect(prisma.account.update).toHaveBeenCalled(); // Legacy field update
      expect(result).toBeDefined();
    });

    it("should remove existing token for device when deviceId provided", async () => {
      const { registerPushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await registerPushTokenService({
        accountId: "account-1",
        token: "ExponentPushToken[abc123]",
        platform: "ios",
        deviceId: "device-1",
      });

      expect((prisma as any).pushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          device_id: "device-1",
        },
      });
    });
  });

  describe("removePushTokenService", () => {
    beforeEach(() => {
      (prisma as any).pushToken = {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      };
      prisma.account.findUnique.mockResolvedValue({
        id: "account-1",
        push_token: "token-to-remove",
      });
      prisma.account.update.mockResolvedValue({ id: "account-1" });
    });

    it("should throw BadRequestError if accountId is missing", async () => {
      const { removePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(
        removePushTokenService({
          accountId: "",
        })
      ).rejects.toThrow(BadRequestError);
    });

    it("should remove all push tokens for account when no token or deviceId specified", async () => {
      const { removePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await removePushTokenService({
        accountId: "account-1",
      });

      expect((prisma as any).pushToken.deleteMany).toHaveBeenCalledWith({
        where: { account_id: "account-1" },
      });
      expect(prisma.account.update).toHaveBeenCalled(); // Clear legacy field
      expect(result).toBe(1);
    });

    it("should remove specific token when token specified", async () => {
      const { removePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await removePushTokenService({
        accountId: "account-1",
        token: "specific-token",
      });

      expect((prisma as any).pushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          token: "specific-token",
        },
      });
    });

    it("should remove tokens for specific device when deviceId specified", async () => {
      const { removePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await removePushTokenService({
        accountId: "account-1",
        deviceId: "device-1",
      });

      expect((prisma as any).pushToken.deleteMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          device_id: "device-1",
        },
      });
    });
  });

  describe("getAccountPushTokensService", () => {
    beforeEach(() => {
      (prisma as any).pushToken = {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "token-1",
            account_id: "account-1",
            token: "ExponentPushToken[abc]",
            platform: "ios",
            is_active: true,
            updated_at: new Date(),
          },
        ]),
      };
    });

    it("should throw BadRequestError if accountId is missing", async () => {
      const { getAccountPushTokensService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await expect(getAccountPushTokensService("")).rejects.toThrow(BadRequestError);
    });

    it("should return active push tokens for account", async () => {
      const { getAccountPushTokensService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountPushTokensService("account-1");

      expect((prisma as any).pushToken.findMany).toHaveBeenCalledWith({
        where: {
          account_id: "account-1",
          is_active: true,
        },
        orderBy: {
          updated_at: "desc",
        },
      });
      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe("deactivatePushTokenService", () => {
    beforeEach(() => {
      (prisma as any).pushToken = {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      };
      prisma.account.updateMany.mockResolvedValue({ count: 1 });
    });

    it("should deactivate token in both push_tokens table and legacy field", async () => {
      const { deactivatePushTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      await deactivatePushTokenService("token-to-deactivate");

      expect((prisma as any).pushToken.updateMany).toHaveBeenCalledWith({
        where: { token: "token-to-deactivate" },
        data: { is_active: false },
      });
      expect(prisma.account.updateMany).toHaveBeenCalledWith({
        where: { push_token: "token-to-deactivate" },
        data: {
          push_token: null,
          push_token_platform: null,
        },
      });
    });
  });

  // =============================================================
  // TOKEN LOOKUP TESTS
  // =============================================================

  describe("getAccountByVerificationTokenService", () => {
    it("should return null if no token provided", async () => {
      const { getAccountByVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountByVerificationTokenService("");
      expect(result).toBeNull();
    });

    it("should return account if valid verification token exists", async () => {
      const mockAccount = {
        id: "account-1",
        email: "test@example.com",
        email_verification_token: "valid-token",
        email_verification_expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };
      prisma.account.findFirst.mockResolvedValue(mockAccount);

      const { getAccountByVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountByVerificationTokenService("valid-token");

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          email_verification_token: "valid-token",
          email_verification_expires: {
            gt: expect.any(Date),
          },
          deleted_at: null,
        },
      });
      expect(result).toEqual(mockAccount);
    });

    it("should return null if token is expired or not found", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { getAccountByVerificationTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountByVerificationTokenService("invalid-token");
      expect(result).toBeNull();
    });
  });

  describe("getAccountBySetupTokenService", () => {
    it("should return null if no token provided", async () => {
      const { getAccountBySetupTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountBySetupTokenService("");
      expect(result).toBeNull();
    });

    it("should return account if valid setup token exists", async () => {
      const mockAccount = {
        id: "account-1",
        email: "test@example.com",
        initial_setup_token: "valid-setup-token",
        initial_setup_expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };
      prisma.account.findFirst.mockResolvedValue(mockAccount);

      const { getAccountBySetupTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountBySetupTokenService("valid-setup-token");

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          initial_setup_token: "valid-setup-token",
          initial_setup_expires: {
            gt: expect.any(Date),
          },
          deleted_at: null,
        },
      });
      expect(result).toEqual(mockAccount);
    });

    it("should return null if setup token is expired or not found", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      const { getAccountBySetupTokenService } =
        await import("../../../../../src/services/db/auth/account-service.js");

      const result = await getAccountBySetupTokenService("invalid-token");
      expect(result).toBeNull();
    });
  });
});
