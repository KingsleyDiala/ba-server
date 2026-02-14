import { jest } from "@jest/globals";

// Mock ImapFlow client
const mockImapClient = {
  connect: jest.fn().mockResolvedValue(undefined),
  logout: jest.fn().mockResolvedValue(undefined),
  mailboxOpen: jest.fn().mockResolvedValue({ exists: 10, uidNext: 100 }),
  messageFlagsAdd: jest.fn().mockResolvedValue(undefined),
  messageFlagsRemove: jest.fn().mockResolvedValue(undefined),
  messageMove: jest.fn().mockResolvedValue({ uidMap: new Map([[12345, 54321]]) }),
  messageDelete: jest.fn().mockResolvedValue(undefined),
  search: jest.fn().mockResolvedValue([1, 2, 3]),
  fetch: jest.fn(),
  capabilities: new Map([["IMAP4rev1", true]]),
  serverInfo: { name: "Mock IMAP Server" },
};

jest.unstable_mockModule("imapflow", () => ({
  __esModule: true,
  ImapFlow: jest.fn(() => mockImapClient),
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock email encryption service
jest.unstable_mockModule("../../../../src/services/email/email-encryption-service.js", () => ({
  __esModule: true,
  decryptPassword: jest.fn((encrypted: string) => `decrypted_${encrypted}`),
}));

// Mock environment utility to enable external services in tests
jest.unstable_mockModule("../../../../src/utils/environment.js", () => ({
  __esModule: true,
  isExternalServicesEnabled: jest.fn(() => true),
  getEnvironment: jest.fn(() => "test"),
  isTestEnvironment: jest.fn(() => true),
  isProductionEnvironment: jest.fn(() => false),
}));

// Mock Prisma client
const mockPrisma = {
  emailAccount: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  email: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    updateMany: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const encryptionService = (await import(
  "../../../../src/services/email/email-encryption-service.js"
)) as any;

const {
  testImapConnection,
  syncEmails,
  getMailboxFolders,
  syncFolder,
  fullSync,
  testEmailAccountConnection,
  markEmailRead,
  moveEmail,
  deleteEmail,
} = await import("../../../../src/services/email/imap-service.js");

const { NotFoundError } = await import("../../../../src/middleware/appError.js");

describe("IMAP Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset decryptPassword mock to its default implementation
    encryptionService.decryptPassword.mockImplementation(
      (encrypted: string) => `decrypted_${encrypted}`
    );
    // Reset mock client
    mockImapClient.connect.mockResolvedValue(undefined);
    mockImapClient.logout.mockResolvedValue(undefined);
    mockImapClient.mailboxOpen.mockResolvedValue({ exists: 10, uidNext: 100 });
    mockImapClient.messageFlagsAdd.mockResolvedValue(undefined);
    mockImapClient.messageFlagsRemove.mockResolvedValue(undefined);
    mockImapClient.messageMove.mockResolvedValue({ uidMap: new Map([[12345, 54321]]) });
    mockImapClient.messageDelete.mockResolvedValue(undefined);
    mockImapClient.search.mockResolvedValue([1, 2, 3]);
  });

  describe("testImapConnection", () => {
    it("should return success for valid configuration", async () => {
      const config = {
        host: "imap.example.com",
        port: 993,
        secure: true,
        username: "user@example.com",
        password: "password",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(true);
      expect(result.serverInfo).toBeDefined();
      expect(result.serverInfo?.name).toBeDefined();
      expect(result.serverInfo?.capabilities).toBeDefined();
    });

    it("should return failure for missing host", async () => {
      const config = {
        host: "",
        port: 993,
        secure: true,
        username: "user@example.com",
        password: "password",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Missing required connection parameters");
    });

    it("should return failure for missing username", async () => {
      const config = {
        host: "imap.example.com",
        port: 993,
        secure: true,
        username: "",
        password: "password",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Missing required connection parameters");
    });

    it("should return failure for missing password", async () => {
      const config = {
        host: "imap.example.com",
        port: 993,
        secure: true,
        username: "user@example.com",
        password: "",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Missing required connection parameters");
    });

    it("should return failure for invalid port (0)", async () => {
      const config = {
        host: "imap.example.com",
        port: 0,
        secure: true,
        username: "user@example.com",
        password: "password",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid port number");
    });

    it("should return failure for invalid port (negative)", async () => {
      const config = {
        host: "imap.example.com",
        port: -1,
        secure: true,
        username: "user@example.com",
        password: "password",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid port number");
    });

    it("should return failure for invalid port (too high)", async () => {
      const config = {
        host: "imap.example.com",
        port: 70000,
        secure: true,
        username: "user@example.com",
        password: "password",
      };

      const result = await testImapConnection(config);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Invalid port number");
    });
  });

  describe("syncEmails", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
      is_active: true,
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
      mockPrisma.emailAccount.update.mockResolvedValue({});
    });

    it("should throw NotFoundError if email account does not exist", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(null);

      await expect(syncEmails("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should return empty result for inactive account", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue({
        ...mockEmailAccount,
        is_active: false,
      });

      const result = await syncEmails("account-1");

      expect(result.synced).toBe(0);
      expect(result.errors).toContain("Email account is not active");
    });

    it("should decrypt password and sync", async () => {
      // Set up fetch mock to return an async iterator
      mockImapClient.fetch.mockReturnValue({
        async *[Symbol.asyncIterator]() {
          // Empty iterator - no messages
        },
      });

      const result = await syncEmails("account-1");

      expect(encryptionService.decryptPassword).toHaveBeenCalledWith(
        "encrypted_password"
      );
      expect(result).toBeDefined();
      expect(result.synced).toBe(0);
    });

    it("should return error if decryption fails", async () => {
      encryptionService.decryptPassword.mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      await expect(syncEmails("account-1")).rejects.toThrow("Decryption failed");
    });

    it.skip("should update last_sync_at timestamp", async () => {
      // TODO: This test needs updated mocks for the refactored syncMailbox function
      mockImapClient.fetch.mockReturnValue({
        async *[Symbol.asyncIterator]() {
          // Empty iterator - no messages
        },
      });

      await syncEmails("account-1");

      expect(mockPrisma.emailAccount.update).toHaveBeenCalledWith({
        where: { id: "account-1" },
        data: { last_sync_at: expect.any(Date) },
      });
    });

    it("should accept optional sync options", async () => {
      const result = await syncEmails("account-1", {
        folder: "INBOX",
        since: new Date("2024-01-01"),
        limit: 50,
      });

      expect(result).toBeDefined();
    });
  });

  describe("getMailboxFolders", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
      is_active: true,
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
    });

    it("should return standard folders even if email account does not exist", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(null);

      const result = await getMailboxFolders("nonexistent");

      // Implementation returns standard folders even if account doesn't exist
      expect(result).toEqual(["INBOX", "Sent", "Drafts", "Trash", "Spam", "Archive"]);
    });

    it("should return standard folders for inactive account", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue({
        ...mockEmailAccount,
        is_active: false,
      });

      const result = await getMailboxFolders("account-1");

      expect(result).toContain("INBOX");
      expect(result).toContain("Sent");
      expect(result).toContain("Drafts");
      expect(result).toContain("Trash");
    });

    it("should return standard folders (placeholder implementation)", async () => {
      const result = await getMailboxFolders("account-1");

      expect(result).toContain("INBOX");
      expect(result).toContain("Sent");
      expect(result).toContain("Drafts");
      expect(result).toContain("Trash");
      expect(result).toContain("Spam");
      expect(result).toContain("Archive");
    });

    it("should return standard folders if decryption fails", async () => {
      encryptionService.decryptPassword.mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      const result = await getMailboxFolders("account-1");

      expect(result).toContain("INBOX");
    });
  });

  describe("syncFolder", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
      is_active: true,
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
      mockPrisma.emailAccount.update.mockResolvedValue({});
    });

    it("should sync a specific folder", async () => {
      const result = await syncFolder("account-1", "Sent");

      expect(result).toBeDefined();
      expect(result.synced).toBe(0);
    });

    it("should pass options to syncEmails", async () => {
      const result = await syncFolder("account-1", "INBOX", {
        since: new Date("2024-01-01"),
        limit: 100,
      });

      expect(result).toBeDefined();
    });
  });

  describe("fullSync", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
      is_active: true,
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
      mockPrisma.emailAccount.update.mockResolvedValue({});
    });

    it("should sync all standard folders", async () => {
      const result = await fullSync("account-1");

      expect(result.folderResults).toBeDefined();
      expect(Object.keys(result.folderResults)).toContain("INBOX");
      expect(Object.keys(result.folderResults)).toContain("Sent");
    });

    it("should aggregate total synced count", async () => {
      const result = await fullSync("account-1");

      expect(result.totalSynced).toBe(0); // Placeholder returns 0 for each folder
    });

    it("should handle errors in individual folders", async () => {
      mockPrisma.emailAccount.findUnique
        .mockResolvedValueOnce(mockEmailAccount) // First call
        .mockResolvedValueOnce(null); // Subsequent calls fail

      const result = await fullSync("account-1");

      expect(result.folderResults).toBeDefined();
    });
  });

  describe("testEmailAccountConnection", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
    });

    it("should return error if email account does not exist", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(null);

      const result = await testEmailAccountConnection("nonexistent");

      expect(result.success).toBe(false);
      expect(result.error).toContain("not found");
    });

    it("should return success for valid account", async () => {
      const result = await testEmailAccountConnection("account-1");

      expect(result.success).toBe(true);
    });

    it("should return failure if decryption fails", async () => {
      encryptionService.decryptPassword.mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      const result = await testEmailAccountConnection("account-1");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Decryption failed");
    });
  });

  describe("markEmailRead", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
    };

    const mockEmail = {
      id: "email-1",
      email_account_id: "account-1",
      imap_uid: 12345,
      folder: "INBOX",
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
      mockPrisma.email.findFirst.mockResolvedValue(mockEmail);
      mockPrisma.email.updateMany.mockResolvedValue({ count: 1 });
    });

    it("should mark email as read", async () => {
      const result = await markEmailRead("account-1", 12345, true);

      expect(mockPrisma.email.updateMany).toHaveBeenCalledWith({
        where: {
          email_account_id: "account-1",
          imap_uid: 12345,
        },
        data: { is_read: true },
      });
      expect(result.success).toBe(true);
    });

    it("should mark email as unread", async () => {
      const result = await markEmailRead("account-1", 12345, false);

      expect(mockPrisma.email.updateMany).toHaveBeenCalledWith({
        where: {
          email_account_id: "account-1",
          imap_uid: 12345,
        },
        data: { is_read: false },
      });
      expect(result.success).toBe(true);
    });

    it("should return error if email not found in database", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      const result = await markEmailRead("account-1", 12345, true);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Email not found in database");
    });

    it("should return error if IMAP connection fails but still update database", async () => {
      mockImapClient.connect.mockRejectedValue(new Error("IMAP connection failed"));

      const result = await markEmailRead("account-1", 12345, true);

      // Should still update database even if IMAP fails
      expect(mockPrisma.email.updateMany).toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.error).toBe("IMAP connection failed");
    });
  });

  describe("moveEmail", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
    };

    const mockEmail = {
      id: "email-1",
      email_account_id: "account-1",
      imap_uid: 12345,
      folder: "INBOX",
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
      mockPrisma.email.findFirst.mockResolvedValue(mockEmail);
      mockPrisma.email.update.mockResolvedValue({ ...mockEmail, folder: "ARCHIVE" });
    });

    it("should move email to a different folder", async () => {
      const result = await moveEmail("account-1", 12345, "Archive");

      expect(result.success).toBe(true);
      expect(mockImapClient.messageMove).toHaveBeenCalled();
    });

    it("should return error if email not found in database", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      const result = await moveEmail("account-1", 12345, "Archive");

      expect(result.success).toBe(false);
      expect(result.error).toBe("Email not found in database");
    });

    it("should return error if IMAP move fails", async () => {
      mockImapClient.connect.mockRejectedValue(new Error("IMAP move failed"));

      const result = await moveEmail("account-1", 12345, "Archive");

      expect(result.success).toBe(false);
      expect(result.error).toBe("IMAP move failed");
    });
  });

  describe("deleteEmail", () => {
    const mockEmailAccount = {
      id: "account-1",
      imap_host: "imap.example.com",
      imap_port: 993,
      imap_secure: true,
      imap_username: "user@example.com",
      imap_password_encrypted: "encrypted_password",
    };

    const mockEmail = {
      id: "email-1",
      email_account_id: "account-1",
      imap_uid: 12345,
      folder: "INBOX",
    };

    beforeEach(() => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(mockEmailAccount);
      mockPrisma.email.findFirst.mockResolvedValue(mockEmail);
      mockPrisma.email.deleteMany.mockResolvedValue({ count: 1 });
      mockPrisma.email.update.mockResolvedValue({ ...mockEmail, folder: "TRASH" });
    });

    it("should move email to trash for non-permanent delete", async () => {
      const result = await deleteEmail("account-1", 12345, false);

      expect(result.success).toBe(true);
      expect(mockImapClient.messageMove).toHaveBeenCalledWith({ uid: 12345 }, "Trash");
    });

    it("should permanently delete email", async () => {
      const result = await deleteEmail("account-1", 12345, true);

      expect(result.success).toBe(true);
      expect(mockImapClient.messageFlagsAdd).toHaveBeenCalledWith({ uid: 12345 }, ["\\Deleted"]);
      expect(mockImapClient.messageDelete).toHaveBeenCalled();
    });

    it("should return error if email not found in database", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      const result = await deleteEmail("account-1", 12345, false);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Email not found in database");
    });

    it("should return error if IMAP delete fails", async () => {
      mockImapClient.connect.mockRejectedValue(new Error("IMAP delete failed"));

      const result = await deleteEmail("account-1", 12345, true);

      expect(result.success).toBe(false);
      expect(result.error).toBe("IMAP delete failed");
    });
  });
});
