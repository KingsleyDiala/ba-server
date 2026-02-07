import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock email account service
jest.unstable_mockModule("../../../../src/services/db/email/email-account-service.js", () => ({
  __esModule: true,
  getAllEmailAccounts: jest.fn(),
  getEmailAccount: jest.fn(),
  createEmailAccount: jest.fn(),
  updateEmailAccount: jest.fn(),
  deleteEmailAccount: jest.fn(),
  grantAccess: jest.fn(),
  revokeAccess: jest.fn(),
  getAccessList: jest.fn(),
  testConnection: jest.fn(),
  checkEmailAccountExists: jest.fn(),
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "de"),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: jest.fn((key: string) => `success.${key}`),
    tError: jest.fn((key: string) => `error.${key}`),
  })),
}));

// Mock email encryption service
jest.unstable_mockModule("../../../../src/services/email/email-encryption-service.js", () => ({
  __esModule: true,
  encryptPassword: jest.fn((password: string) => `encrypted_${password}`),
  decryptPassword: jest.fn((encrypted: string) => `decrypted_${encrypted}`),
}));

// Import mocked services
const emailAccountService = (await import(
  "../../../../src/services/db/email/email-account-service.js"
)) as any;

// Import controller functions
const {
  getEmailAccounts,
  getEmailAccountById,
  createNewEmailAccount,
  updateExistingEmailAccount,
  deleteExistingEmailAccount,
  testEmailAccountConnection,
  grantEmailAccountAccess,
  revokeEmailAccountAccess,
  getEmailAccountAccessList,
} = await import("../../../../src/controllers/email/email-account-controller.js");

describe("Email Account Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getEmailAccounts", () => {
    // Mock data uses DATABASE field names (email_address, is_active)
    // Controller transforms to frontend format (email, status)
    const mockAccountsData = {
      data: [
        {
          id: "account-1",
          name: "Support",
          email_address: "support@example.com",
          is_active: true,
          last_sync_at: null,
        },
        {
          id: "account-2",
          name: "Sales",
          email_address: "sales@example.com",
          is_active: true,
          last_sync_at: null,
        },
      ],
      pagination: {
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      },
    };

    // Expected transformed data (FRONTEND format)
    const expectedTransformedData = [
      {
        id: "account-1",
        name: "Support",
        email: "support@example.com",
        provider: "IMAP",
        status: "ACTIVE",
        is_default: false,
        last_sync_at: null,
        error_message: null,
        created_at: undefined,
        updated_at: undefined,
        imap_host: undefined,
        imap_port: undefined,
        smtp_host: undefined,
        smtp_port: undefined,
        sync_frequency_minutes: undefined,
        _count: undefined,
      },
      {
        id: "account-2",
        name: "Sales",
        email: "sales@example.com",
        provider: "IMAP",
        status: "ACTIVE",
        is_default: false,
        last_sync_at: null,
        error_message: null,
        created_at: undefined,
        updated_at: undefined,
        imap_host: undefined,
        imap_port: undefined,
        smtp_host: undefined,
        smtp_port: undefined,
        sync_frequency_minutes: undefined,
        _count: undefined,
      },
    ];

    beforeEach(() => {
      emailAccountService.getAllEmailAccounts.mockResolvedValue(mockAccountsData);
    });

    it("should retrieve all email accounts with default pagination", async () => {
      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith({
        filters: {
          search: undefined,
          is_active: undefined,
        },
        page: 1,
        limit: 50,
        sortBy: undefined,
        sortOrder: undefined,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.accounts_retrieved",
        data: expectedTransformedData,
        pagination: mockAccountsData.pagination,
      });
    });

    it("should apply search filter", async () => {
      mockReq.query = { search: "support" };

      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            search: "support",
          }),
        })
      );
    });

    it("should apply is_active filter when true", async () => {
      mockReq.query = { is_active: "true" };

      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            is_active: true,
          }),
        })
      );
    });

    it("should apply is_active filter when false", async () => {
      mockReq.query = { is_active: "false" };

      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            is_active: false,
          }),
        })
      );
    });

    it("should apply pagination parameters", async () => {
      mockReq.query = { page: "2", limit: "25" };

      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          limit: 25,
        })
      );
    });

    it("should limit max results to 100", async () => {
      mockReq.query = { limit: "500" };

      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
        })
      );
    });

    it("should apply sorting parameters", async () => {
      mockReq.query = { sortBy: "name", sortOrder: "desc" };

      await getEmailAccounts(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAllEmailAccounts).toHaveBeenCalledWith(
        expect.objectContaining({
          sortBy: "name",
          sortOrder: "desc",
        })
      );
    });
  });

  describe("getEmailAccountById", () => {
    // Mock uses DATABASE field names
    const mockAccount = {
      id: "account-1",
      name: "Support",
      email_address: "support@example.com",
      imap_host: "imap.example.com",
      smtp_host: "smtp.example.com",
      is_active: true,
      last_sync_at: null,
    };

    beforeEach(() => {
      emailAccountService.getEmailAccount.mockResolvedValue(mockAccount);
    });

    it("should retrieve email account by id", async () => {
      mockReq.params = { id: "account-1" };

      await getEmailAccountById(mockReq, mockRes, mockNext);

      expect(emailAccountService.getEmailAccount).toHaveBeenCalledWith("account-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.account_retrieved",
        data: expect.objectContaining({
          id: "account-1",
          name: "Support",
          email: "support@example.com",
          status: "ACTIVE",
          imap_host: "imap.example.com",
          smtp_host: "smtp.example.com",
        }),
      });
    });
  });

  describe("createNewEmailAccount", () => {
    // Mock uses DATABASE field names
    const mockCreatedAccount = {
      id: "account-new",
      name: "New Account",
      email_address: "new@example.com",
      is_active: true,
      last_sync_at: null,
    };

    const createData = {
      name: "New Account",
      email: "new@example.com",
      email_address: "new@example.com",
      username: "user@example.com",
      password: "password123",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
      smtp_host: "smtp.example.com",
      smtp_port: 587,
      smtp_secure: true,
      smtp_username: "user@example.com",
      smtp_password_encrypted: "encrypted_password",
    };

    beforeEach(() => {
      emailAccountService.createEmailAccount.mockResolvedValue(mockCreatedAccount);
    });

    it("should create new email account", async () => {
      mockReq.body = createData;

      await createNewEmailAccount(mockReq, mockRes, mockNext);

      // Controller transforms frontend data to service format
      expect(emailAccountService.createEmailAccount).toHaveBeenCalledWith({
        email_address: createData.email,
        name: createData.name,
        imap_host: createData.imap_host,
        imap_port: createData.imap_port,
        imap_secure: true, // Default value
        imap_username: createData.username,
        imap_password_encrypted: `encrypted_${createData.password}`,
        smtp_host: createData.smtp_host,
        smtp_port: createData.smtp_port,
        smtp_secure: false, // Default value
        smtp_username: createData.username,
        smtp_password_encrypted: `encrypted_${createData.password}`,
        is_active: true,
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.account_created",
        data: expect.objectContaining({
          id: "account-new",
          name: "New Account",
          email: "new@example.com",
          status: "ACTIVE",
        }),
      });
    });
  });

  describe("updateExistingEmailAccount", () => {
    // Mock uses DATABASE field names
    const mockUpdatedAccount = {
      id: "account-1",
      name: "Updated Account",
      email_address: "updated@example.com",
      is_active: true,
      last_sync_at: null,
    };

    beforeEach(() => {
      emailAccountService.updateEmailAccount.mockResolvedValue(mockUpdatedAccount);
    });

    it("should update email account", async () => {
      mockReq.params = { id: "account-1" };
      mockReq.body = { name: "Updated Account" };

      await updateExistingEmailAccount(mockReq, mockRes, mockNext);

      expect(emailAccountService.updateEmailAccount).toHaveBeenCalledWith("account-1", {
        name: "Updated Account",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.account_updated",
        data: expect.objectContaining({
          id: "account-1",
          name: "Updated Account",
          email: "updated@example.com",
          status: "ACTIVE",
        }),
      });
    });
  });

  describe("deleteExistingEmailAccount", () => {
    beforeEach(() => {
      emailAccountService.deleteEmailAccount.mockResolvedValue(undefined);
    });

    it("should delete email account", async () => {
      mockReq.params = { id: "account-1" };

      await deleteExistingEmailAccount(mockReq, mockRes, mockNext);

      expect(emailAccountService.deleteEmailAccount).toHaveBeenCalledWith("account-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.account_deleted",
      });
    });
  });

  describe("testEmailAccountConnection", () => {
    it("should return success when both IMAP and SMTP connections succeed", async () => {
      mockReq.params = { id: "account-1" };
      emailAccountService.testConnection.mockResolvedValue({
        imap: { success: true, message: "IMAP connected" },
        smtp: { success: true, message: "SMTP connected" },
      });

      await testEmailAccountConnection(mockReq, mockRes, mockNext);

      expect(emailAccountService.testConnection).toHaveBeenCalledWith("account-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.connection_test_success",
        data: {
          imap_connected: true,
          smtp_connected: true,
        },
      });
    });

    it("should return failure when IMAP connection fails", async () => {
      mockReq.params = { id: "account-1" };
      emailAccountService.testConnection.mockResolvedValue({
        imap: { success: false, message: "IMAP connection failed" },
        smtp: { success: true, message: "SMTP connected" },
      });

      await testEmailAccountConnection(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "success.emailAccount.connection_test_failed",
        data: {
          imap_connected: false,
          smtp_connected: true,
          errors: ["IMAP connection failed"],
        },
      });
    });

    it("should return failure when SMTP connection fails", async () => {
      mockReq.params = { id: "account-1" };
      emailAccountService.testConnection.mockResolvedValue({
        imap: { success: true, message: "IMAP connected" },
        smtp: { success: false, message: "SMTP connection failed" },
      });

      await testEmailAccountConnection(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "success.emailAccount.connection_test_failed",
        data: {
          imap_connected: true,
          smtp_connected: false,
          errors: ["SMTP connection failed"],
        },
      });
    });
  });

  describe("grantEmailAccountAccess", () => {
    beforeEach(() => {
      emailAccountService.grantAccess.mockResolvedValue(undefined);
    });

    it("should grant access to email account", async () => {
      mockReq.params = { id: "email-account-1" };
      mockReq.body = { account_id: "account-1" };

      await grantEmailAccountAccess(mockReq, mockRes, mockNext);

      expect(emailAccountService.grantAccess).toHaveBeenCalledWith(
        "email-account-1",
        "account-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.access_granted",
      });
    });
  });

  describe("revokeEmailAccountAccess", () => {
    beforeEach(() => {
      emailAccountService.revokeAccess.mockResolvedValue(undefined);
    });

    it("should revoke access from email account", async () => {
      mockReq.params = { id: "email-account-1", accountId: "account-1" };

      await revokeEmailAccountAccess(mockReq, mockRes, mockNext);

      expect(emailAccountService.revokeAccess).toHaveBeenCalledWith(
        "email-account-1",
        "account-1"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.access_revoked",
      });
    });
  });

  describe("getEmailAccountAccessList", () => {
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
      emailAccountService.getAccessList.mockResolvedValue(mockAccessList);
    });

    it("should retrieve access list for email account", async () => {
      mockReq.params = { id: "email-account-1" };

      await getEmailAccountAccessList(mockReq, mockRes, mockNext);

      expect(emailAccountService.getAccessList).toHaveBeenCalledWith("email-account-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailAccount.access_list_retrieved",
        data: mockAccessList,
      });
    });
  });
});
