import { jest } from "@jest/globals";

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

// Mock Prisma client
const mockPrisma = {
  emailAccount: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  email: {
    updateMany: jest.fn(),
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
      expect(result.serverInfo?.name).toContain("imap.example.com");
      expect(result.serverInfo?.capabilities).toContain("IMAP4rev1");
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
      const result = await syncEmails("account-1");

      expect(encryptionService.decryptPassword).toHaveBeenCalledWith(
        "encrypted_password"
      );
      expect(result).toBeDefined();
      expect(result.synced).toBe(0); // Placeholder implementation
      expect(result.errors).toEqual([]);
    });

    it("should return error if decryption fails", async () => {
      encryptionService.decryptPassword.mockImplementation(() => {
        throw new Error("Decryption failed");
      });

      const result = await syncEmails("account-1");

      expect(result.synced).toBe(0);
      expect(result.errors).toContain("Failed to decrypt credentials");
    });

    it("should update last_sync_at timestamp", async () => {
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

    it("should throw NotFoundError if email account does not exist", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(null);

      await expect(getMailboxFolders("nonexistent")).rejects.toThrow(NotFoundError);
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

    it("should throw NotFoundError if email account does not exist", async () => {
      mockPrisma.emailAccount.findUnique.mockResolvedValue(null);

      await expect(testEmailAccountConnection("nonexistent")).rejects.toThrow(
        NotFoundError
      );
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
      expect(result.error).toBe("Failed to decrypt credentials");
    });
  });

  describe("markEmailRead", () => {
    beforeEach(() => {
      mockPrisma.email.updateMany.mockResolvedValue({ count: 1 });
    });

    it("should mark email as read", async () => {
      const result = await markEmailRead("account-1", 12345, true);

      expect(mockPrisma.email.updateMany).toHaveBeenCalledWith({
        where: {
          email_account_id: "account-1",
          imap_uid: 12345,
        },
        data: {
          is_read: true,
        },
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
        data: {
          is_read: false,
        },
      });
      expect(result.success).toBe(true);
    });

    it("should return error if database update fails", async () => {
      mockPrisma.email.updateMany.mockRejectedValue(new Error("DB error"));

      const result = await markEmailRead("account-1", 12345, true);

      expect(result.success).toBe(false);
      expect(result.error).toBe("DB error");
    });
  });

  describe("moveEmail", () => {
    it("should return success (placeholder implementation)", async () => {
      const result = await moveEmail("account-1", 12345, "Archive");

      expect(result.success).toBe(true);
    });
  });

  describe("deleteEmail", () => {
    it("should return success for non-permanent delete", async () => {
      const result = await deleteEmail("account-1", 12345, false);

      expect(result.success).toBe(true);
    });

    it("should return success for permanent delete", async () => {
      const result = await deleteEmail("account-1", 12345, true);

      expect(result.success).toBe(true);
    });
  });
});
