import { jest } from "@jest/globals";

// Mock Prisma client
jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    emailAccount: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    emailAccountAccess: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    account: {
      findFirst: jest.fn(),
    },
  },
}));

// Mock imap-service
jest.unstable_mockModule("../../../../../src/services/email/imap-service.js", () => ({
  __esModule: true,
  testImapConnectionByAccountId: jest.fn().mockResolvedValue({ success: true }),
}));

// Mock smtp-service
jest.unstable_mockModule("../../../../../src/services/email/smtp-service.js", () => ({
  __esModule: true,
  testSmtpConnectionByAccountId: jest.fn().mockResolvedValue({ success: true }),
}));

// Import modules after mocking
const prisma = (await import("../../../../../src/prismaClient.js")).default as any;

const {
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
} = await import("../../../../../src/services/db/email/email-account-service.js");

const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Email Account Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllEmailAccounts", () => {
    const mockAccounts = [
      {
        id: "account-1",
        name: "Support",
        email_address: "support@example.com",
        is_active: true,
        _count: { emails: 100, drafts: 5, account_access: 2 },
      },
      {
        id: "account-2",
        name: "Sales",
        email_address: "sales@example.com",
        is_active: true,
        _count: { emails: 50, drafts: 2, account_access: 1 },
      },
    ];

    beforeEach(() => {
      prisma.emailAccount.findMany.mockResolvedValue(mockAccounts);
      prisma.emailAccount.count.mockResolvedValue(2);
    });

    it("should return all email accounts with pagination", async () => {
      const result = await getAllEmailAccounts();

      expect(prisma.emailAccount.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { name: "asc" },
        skip: 0,
        take: 50,
      });
      expect(result.data).toEqual(mockAccounts);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      });
    });

    it("should apply search filter", async () => {
      await getAllEmailAccounts({
        filters: { search: "support" },
      });

      expect(prisma.emailAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            OR: [
              { name: { contains: "support", mode: "insensitive" } },
              { email_address: { contains: "support", mode: "insensitive" } },
            ],
          }),
        })
      );
    });

    it("should apply is_active filter", async () => {
      await getAllEmailAccounts({
        filters: { is_active: true },
      });

      expect(prisma.emailAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            is_active: true,
          }),
        })
      );
    });

    it("should apply pagination parameters", async () => {
      await getAllEmailAccounts({
        page: 2,
        limit: 10,
      });

      expect(prisma.emailAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        })
      );
    });

    it("should apply sorting parameters", async () => {
      await getAllEmailAccounts({
        sortBy: "email_address",
        sortOrder: "desc",
      });

      expect(prisma.emailAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { email_address: "desc" },
        })
      );
    });
  });

  describe("getEmailAccount", () => {
    const mockAccount = {
      id: "account-1",
      name: "Support",
      email_address: "support@example.com",
      imap_host: "imap.example.com",
      smtp_host: "smtp.example.com",
      is_active: true,
      account_access: [],
      _count: { emails: 100, drafts: 5, scheduled_emails: 0, templates: 3 },
    };

    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue(mockAccount);
    });

    it("should throw BadRequestError if no ID provided", async () => {
      await expect(getEmailAccount("")).rejects.toThrow(BadRequestError);
    });

    it("should return email account by ID", async () => {
      const result = await getEmailAccount("account-1");

      expect(prisma.emailAccount.findFirst).toHaveBeenCalledWith({
        where: { id: "account-1", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockAccount);
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(getEmailAccount("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("createEmailAccount", () => {
    const createData = {
      name: "New Account",
      email_address: "new@example.com",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
      smtp_host: "smtp.example.com",
      smtp_port: 587,
      smtp_username: "user@example.com",
      smtp_password_encrypted: "encrypted_password",
    };

    const mockCreatedAccount = {
      id: "account-new",
      ...createData,
      imap_secure: true,
      smtp_secure: true,
      is_active: true,
      sync_frequency_minutes: 5,
    };

    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue(null); // No existing account
      prisma.emailAccount.create.mockResolvedValue(mockCreatedAccount);
    });

    it("should create new email account with default values", async () => {
      const result = await createEmailAccount(createData);

      expect(prisma.emailAccount.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "New Account",
          email_address: "new@example.com",
          imap_secure: true,
          smtp_secure: true,
          is_active: true,
          sync_frequency_minutes: 5,
        }),
        include: expect.any(Object),
      });
      expect(result).toEqual(mockCreatedAccount);
    });

    it("should throw ConflictError if email address already exists", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue({ id: "existing" });

      await expect(createEmailAccount(createData)).rejects.toThrow(ConflictError);
    });

    it("should allow custom is_active value", async () => {
      await createEmailAccount({ ...createData, is_active: false });

      expect(prisma.emailAccount.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          is_active: false,
        }),
        include: expect.any(Object),
      });
    });

    it("should allow custom sync_frequency_minutes", async () => {
      await createEmailAccount({ ...createData, sync_frequency_minutes: 15 });

      expect(prisma.emailAccount.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          sync_frequency_minutes: 15,
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("updateEmailAccount", () => {
    const mockExistingAccount = {
      id: "account-1",
      name: "Support",
      email_address: "support@example.com",
    };

    const mockUpdatedAccount = {
      id: "account-1",
      name: "Updated Support",
      email_address: "support@example.com",
    };

    beforeEach(() => {
      prisma.emailAccount.findFirst
        .mockResolvedValueOnce(mockExistingAccount) // checkEmailAccountExists
        .mockResolvedValueOnce(null); // checkEmailAddressInUse (not in use)
      prisma.emailAccount.update.mockResolvedValue(mockUpdatedAccount);
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.emailAccount.findFirst.mockReset();
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(
        updateEmailAccount("nonexistent", { name: "New Name" })
      ).rejects.toThrow(NotFoundError);
    });

    it("should update email account name", async () => {
      const result = await updateEmailAccount("account-1", {
        name: "Updated Support",
      });

      expect(prisma.emailAccount.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: { name: "Updated Support" },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockUpdatedAccount);
    });

    it("should throw ConflictError if email address already in use", async () => {
      prisma.emailAccount.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingAccount) // checkEmailAccountExists
        .mockResolvedValueOnce({ id: "other-account" }); // checkEmailAddressInUse

      await expect(
        updateEmailAccount("account-1", { email_address: "taken@example.com" })
      ).rejects.toThrow(ConflictError);
    });

    it("should update multiple fields", async () => {
      await updateEmailAccount("account-1", {
        name: "Updated",
        is_active: false,
        sync_frequency_minutes: 10,
      });

      expect(prisma.emailAccount.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: {
          name: "Updated",
          is_active: false,
          sync_frequency_minutes: 10,
        },
        include: expect.any(Object),
      });
    });
  });

  describe("deleteEmailAccount", () => {
    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue({ id: "account-1" });
      prisma.emailAccount.update.mockResolvedValue({ id: "account-1", deleted_at: new Date() });
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(deleteEmailAccount("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should soft delete email account", async () => {
      await deleteEmailAccount("account-1");

      expect(prisma.emailAccount.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });
  });

  describe("grantAccess", () => {
    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue({ id: "email-account-1" });
      prisma.account.findFirst.mockResolvedValue({ id: "account-1" });
      prisma.emailAccountAccess.findFirst.mockResolvedValue(null);
      prisma.emailAccountAccess.create.mockResolvedValue({
        id: "access-1",
        email_account_id: "email-account-1",
        account_id: "account-1",
      });
    });

    it("should throw NotFoundError if email account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(grantAccess("nonexistent", "account-1")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(grantAccess("email-account-1", "nonexistent")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw ConflictError if access already exists", async () => {
      prisma.emailAccountAccess.findFirst.mockResolvedValue({ id: "existing" });

      await expect(grantAccess("email-account-1", "account-1")).rejects.toThrow(
        ConflictError
      );
    });

    it("should grant access successfully", async () => {
      await grantAccess("email-account-1", "account-1");

      expect(prisma.emailAccountAccess.create).toHaveBeenCalledWith({
        data: {
          email_account_id: "email-account-1",
          account_id: "account-1",
        },
      });
    });
  });

  describe("revokeAccess", () => {
    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue({ id: "email-account-1" });
      prisma.emailAccountAccess.findFirst.mockResolvedValue({
        id: "access-1",
        email_account_id: "email-account-1",
        account_id: "account-1",
      });
      prisma.emailAccountAccess.delete.mockResolvedValue({});
    });

    it("should throw NotFoundError if email account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(revokeAccess("nonexistent", "account-1")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw NotFoundError if access does not exist", async () => {
      prisma.emailAccountAccess.findFirst.mockResolvedValue(null);

      await expect(revokeAccess("email-account-1", "account-1")).rejects.toThrow(
        NotFoundError
      );
    });

    it("should revoke access successfully", async () => {
      await revokeAccess("email-account-1", "account-1");

      expect(prisma.emailAccountAccess.delete).toHaveBeenCalledWith({
        where: { id: "access-1" },
      });
    });
  });

  describe("getAccessList", () => {
    const mockAccessList = [
      {
        id: "access-1",
        account: { id: "account-1", email: "user1@example.com", name: "User One" },
      },
      {
        id: "access-2",
        account: { id: "account-2", email: "user2@example.com", name: "User Two" },
      },
    ];

    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue({ id: "email-account-1" });
      prisma.emailAccountAccess.findMany.mockResolvedValue(mockAccessList);
    });

    it("should throw NotFoundError if email account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(getAccessList("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should return access list", async () => {
      const result = await getAccessList("email-account-1");

      expect(prisma.emailAccountAccess.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { email_account_id: "email-account-1" },
          include: expect.objectContaining({
            account: expect.any(Object),
          }),
          orderBy: { created_at: "desc" },
        })
      );
      expect(result).toEqual(mockAccessList);
    });
  });

  describe("hasAccess", () => {
    it("should return true if access exists", async () => {
      prisma.emailAccountAccess.findFirst.mockResolvedValue({ id: "access-1" });

      const result = await hasAccess("email-account-1", "account-1");

      expect(result).toBe(true);
    });

    it("should return false if access does not exist", async () => {
      prisma.emailAccountAccess.findFirst.mockResolvedValue(null);

      const result = await hasAccess("email-account-1", "account-1");

      expect(result).toBe(false);
    });
  });

  describe("testConnection", () => {
    const mockAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      smtp_host: "smtp.example.com",
      smtp_port: 587,
    };

    beforeEach(() => {
      prisma.emailAccount.findFirst.mockResolvedValue(mockAccount);
    });

    it("should return connection test result", async () => {
      const result = await testConnection("account-1");

      expect(result).toEqual({
        imap: {
          success: true,
          message: "IMAP connection successful",
        },
        smtp: {
          success: true,
          message: "SMTP connection successful",
        },
      });
    });

    it("should throw NotFoundError if account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      await expect(testConnection("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("checkEmailAccountExists", () => {
    it("should return true if account exists", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue({ id: "account-1" });

      const result = await checkEmailAccountExists("account-1");

      expect(result).toBe(true);
    });

    it("should return false if account does not exist", async () => {
      prisma.emailAccount.findFirst.mockResolvedValue(null);

      const result = await checkEmailAccountExists("nonexistent");

      expect(result).toBe(false);
    });
  });
});
