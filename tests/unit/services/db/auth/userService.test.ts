import { jest } from "@jest/globals";

// Mock account service
const mockCreateUserAccountService = jest.fn();
const mockCheckAccountExist = jest.fn();

jest.unstable_mockModule("../../../../../src/services/db/auth/account-service.js", () => ({
  __esModule: true,
  createUserAccountService: mockCreateUserAccountService,
  checkAccountExist: mockCheckAccountExist,
}));

// Mock email service
const mockSendUserWelcomeEmailService = jest.fn().mockResolvedValue({ status: "sent" });

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/studentEmailService.js", () => ({
  __esModule: true,
  sendUserWelcomeEmailService: mockSendUserWelcomeEmailService,
}));

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    user: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
  getAllUsersService,
  getUserService,
  createUserService,
  updateUserService,
  deleteUsersService,
  checkUserExist,
} = await import("../../../../../src/services/db/auth/userService.js");

const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("User Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateUserAccountService.mockReset();
    mockCheckAccountExist.mockReset();
    mockSendUserWelcomeEmailService.mockReset();
    mockSendUserWelcomeEmailService.mockResolvedValue({ status: "sent" });
  });

  describe("getAllUsersService", () => {
    const mockUsers = [
      {
        id: "user-1",
        email: "user1@example.com",
        first_name: "John",
        last_name: "Doe",
        deleted_at: null,
        roles: [],
        image: null,
      },
      {
        id: "user-2",
        email: "user2@example.com",
        first_name: "Jane",
        last_name: "Smith",
        deleted_at: null,
        roles: [],
        image: null,
      },
    ];

    it("should return all non-deleted users with relations", async () => {
      prisma.user.findMany.mockResolvedValue(mockUsers);

      const result = await getAllUsersService();

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          deleted_at: null,
          accounts: { none: { provider: "system" } },
        },
        include: expect.objectContaining({ image: true }),
      });
      expect(result).toBeDefined();
      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("getUserService", () => {
    const mockUser = {
      id: "user-1",
      email: "test@example.com",
      first_name: "John",
      last_name: "Doe",
      deleted_at: null,
      roles: [],
      image: null,
    };

    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue(mockUser);
    });

    it("should throw BadRequestError if no identifier is provided", async () => {
      await expect(getUserService({})).rejects.toThrow(BadRequestError);
      await expect(getUserService({})).rejects.toThrow("No record specified.");
    });

    it("should throw NotFoundError if user does not exist", async () => {
      prisma.user.findFirst
        .mockResolvedValueOnce(null) // First call for checkUserExist
        .mockResolvedValueOnce(null); // Second call for actual query

      await expect(getUserService({ id: "nonexistent" })).rejects.toThrow(NotFoundError);
      await expect(getUserService({ id: "nonexistent" })).rejects.toThrow(
        "User not found with id nonexistent"
      );
    });

    it("should return user by id", async () => {
      const result = await getUserService({ id: "user-1" });

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(2); // Once for checkUserExist, once for actual query
      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          OR: [{ id: "user-1" }, { email: undefined }],
          deleted_at: null,
        },
        include: expect.objectContaining({ image: true }),
      });
      expect(result).toBeDefined();
    });

    it("should return user by email", async () => {
      const result = await getUserService({ email: "test@example.com" });

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(2);
      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          OR: [{ id: undefined }, { email: "test@example.com" }],
          deleted_at: null,
        },
        include: expect.objectContaining({ image: true }),
      });
      expect(result).toBeDefined();
    });

    it("should return user by both id and email", async () => {
      const result = await getUserService({ id: "user-1", email: "test@example.com" });

      expect(prisma.user.findFirst).toHaveBeenNthCalledWith(2, {
        where: {
          OR: [{ id: "user-1" }, { email: "test@example.com" }],
          deleted_at: null,
        },
        include: expect.objectContaining({ image: true }),
      });
      expect(result).toBeDefined();
    });
  });

  describe("createUserService", () => {
    const mockCreatedUser = {
      id: "user-1",
      email: "new@example.com",
      first_name: "New",
      last_name: "User",
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      accounts: [],
      roles: [],
      image: null,
    };

    const mockCreatedUserWithAccount = {
      ...mockCreatedUser,
      accounts: [{ id: "account-1", user_id: "user-1", deleted_at: null, account_roles: [] }],
    };

    const mockCreatedAccountResult = {
      account: {
        id: "account-1",
        email: "new@example.com",
        entity_type: "USER",
        entity_id: "user-1",
      },
      verificationToken: "mock-verification-token-123",
    };

    beforeEach(() => {
      prisma.user.create.mockResolvedValue(mockCreatedUser);
      mockCheckAccountExist.mockResolvedValue(false); // No account exists by default
      mockCreateUserAccountService.mockResolvedValue(mockCreatedAccountResult);
      prisma.user.findUnique.mockResolvedValue(mockCreatedUserWithAccount);
    });

    it("should create user and automatically create an account with email onboarding", async () => {
      const userData = {
        email: "new@example.com",
        first_name: "New",
        last_name: "User",
        status: "ACTIVE",
      } as any;

      const result = await createUserService(userData);

      // Should check if account exists for this user
      expect(mockCheckAccountExist).toHaveBeenCalledWith({
        entity_type: "USER",
        entity_id: "user-1",
      });

      // Should create a passwordless account with verification token
      expect(mockCreateUserAccountService).toHaveBeenCalledWith({
        email: "new@example.com",
        entityId: "user-1",
      });

      // Should send welcome email with verification token (non-blocking)
      // Wait for the promise to resolve
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(mockSendUserWelcomeEmailService).toHaveBeenCalledWith({
        email: "new@example.com",
        firstName: "New",
        verificationToken: "mock-verification-token-123",
        language: "de",
      });

      // Should re-fetch user with the new account
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: "user-1" },
        include: expect.any(Object),
      });

      // User should be created without temporary_password field
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.not.objectContaining({ temporary_password: expect.anything() }),
        include: expect.any(Object),
      });
    });

    it("should create user without account if user has no email", async () => {
      const userWithoutEmail = {
        ...mockCreatedUser,
        email: null,
      };
      prisma.user.create.mockResolvedValue(userWithoutEmail);

      const userData = {
        email: null,
        first_name: "New",
        last_name: "User",
        status: "ACTIVE",
      } as any;

      await createUserService(userData);

      // Should NOT try to create an account
      expect(mockCheckAccountExist).not.toHaveBeenCalled();
      expect(mockCreateUserAccountService).not.toHaveBeenCalled();
    });

    it("should not create duplicate account if one already exists", async () => {
      mockCheckAccountExist.mockResolvedValue(true); // Account already exists

      const userData = {
        email: "new@example.com",
        first_name: "New",
        last_name: "User",
        status: "ACTIVE",
      } as any;

      await createUserService(userData);

      // Should check if account exists
      expect(mockCheckAccountExist).toHaveBeenCalled();

      // Should NOT create a new account
      expect(mockCreateUserAccountService).not.toHaveBeenCalled();
    });

    it("should still return user even if account creation fails", async () => {
      mockCreateUserAccountService.mockRejectedValue(new Error("Account creation failed"));

      const userData = {
        email: "new@example.com",
        first_name: "New",
        last_name: "User",
        status: "ACTIVE",
      } as any;

      const result = await createUserService(userData);

      // User should still be returned despite account creation failure
      expect(result).toBeDefined();
      expect(result.id).toBe("user-1");
    });

    it("should create user with all optional fields", async () => {
      const userData = {
        email: "new@example.com",
        first_name: "New",
        last_name: "User",
        status: "ACTIVE",
        phone: "+1234567890",
        address: "123 Main St",
        date_of_birth: new Date("1990-01-01"),
        gender: "MALE",
        nationality: "US",
        id_number: "123456789",
      } as any;

      const result = await createUserService(userData);

      expect(prisma.user.create).toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });

  describe("updateUserService", () => {
    const mockUpdatedUser = {
      id: "user-1",
      email: "updated@example.com",
      first_name: "Updated",
      last_name: "User",
      roles: [],
      image: null,
    };

    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" }); // User exists
      prisma.user.update.mockResolvedValue(mockUpdatedUser);
    });

    it("should throw BadRequestError if no ID is provided", async () => {
      await expect(updateUserService("", {})).rejects.toThrow(BadRequestError);
      await expect(updateUserService("", {})).rejects.toThrow("User ID is required");
    });

    it("should throw NotFoundError if user does not exist", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(updateUserService("nonexistent", {})).rejects.toThrow(NotFoundError);
      await expect(updateUserService("nonexistent", {})).rejects.toThrow(
        "User not found with id nonexistent"
      );
    });

    it("should update user successfully", async () => {
      const updateData = {
        email: "updated@example.com",
        first_name: "Updated",
        last_name: "User",
      };

      const result = await updateUserService("user-1", updateData);

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: undefined }, { id: "user-1" }],
          deleted_at: null,
        },
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: updateData,
        include: expect.objectContaining({ image: true }),
      });
      expect(result).toBeDefined();
    });

    it("should update user with partial data", async () => {
      const updateData = {
        first_name: "UpdatedName",
      };

      const result = await updateUserService("user-1", updateData);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: updateData,
        include: expect.objectContaining({ image: true }),
      });
      expect(result).toBeDefined();
    });
  });

  describe("deleteUsersService", () => {
    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" }); // User exists
      prisma.user.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should throw NotFoundError if any user does not exist", async () => {
      // Reset the mock to set specific behavior for this test
      prisma.user.findFirst.mockReset();

      // First call for checkUserExist with id "user-1" - should return a user (exists)
      prisma.user.findFirst.mockResolvedValueOnce({ id: "user-1" });

      // Second call for checkUserExist with id "nonexistent" - should return null (doesn't exist)
      prisma.user.findFirst.mockResolvedValueOnce(null);

      await expect(deleteUsersService(["user-1", "nonexistent"])).rejects.toThrow(NotFoundError);
    });

    it("should soft delete all provided users", async () => {
      const userIds = ["user-1", "user-2"];

      const result = await deleteUsersService(userIds);

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(2); // Check each user exists

      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: { in: userIds }, deleted_at: null },
        data: {
          deleted_at: expect.any(Date),
          status: "DEACTIVATED",
        },
      });
      expect(result).toBe(true);
    });

    it("should handle single user deletion", async () => {
      const result = await deleteUsersService(["user-1"]);

      expect(prisma.user.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["user-1"] }, deleted_at: null },
        data: {
          deleted_at: expect.any(Date),
          status: "DEACTIVATED",
        },
      });
      expect(result).toBe(true);
    });
  });

  describe("checkUserExist", () => {
    it("should return false if no identifier is provided", async () => {
      const result = await checkUserExist({});
      expect(result).toBe(false);
    });

    it("should return true if user exists by id", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      const result = await checkUserExist({ id: "user-1" });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: undefined }, { id: "user-1" }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should return false if user does not exist", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      const result = await checkUserExist({ id: "nonexistent" });
      expect(result).toBe(false);
    });

    it("should check by email", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      const result = await checkUserExist({ email: "test@example.com" });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: "test@example.com" }, { id: undefined }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should check by both email and id", async () => {
      prisma.user.findFirst.mockResolvedValue({ id: "user-1" });

      const result = await checkUserExist({
        email: "test@example.com",
        id: "user-1",
      });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ email: "test@example.com" }, { id: "user-1" }],
          deleted_at: null,
        },
      });
      expect(result).toBe(true);
    });

    it("should return false for soft-deleted user", async () => {
      prisma.user.findFirst.mockResolvedValue(null); // Soft-deleted users are excluded

      const result = await checkUserExist({ id: "deleted-user" });
      expect(result).toBe(false);
    });
  });
});
