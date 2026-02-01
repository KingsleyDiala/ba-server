import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock email service
jest.unstable_mockModule("../../../../src/services/db/email/email-service.js", () => ({
  __esModule: true,
  getAllEmails: jest.fn(),
  getEmail: jest.fn(),
  updateEmail: jest.fn(),
  deleteEmail: jest.fn(),
  bulkUpdateEmails: jest.fn(),
  bulkDeleteEmails: jest.fn(),
  searchEmails: jest.fn(),
  getEmailStats: jest.fn(),
}));

// Mock response translation helper
jest.unstable_mockModule("../../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "de"),
  createTranslationHelpers: jest.fn(() => ({
    tSuccess: jest.fn((key: string, params?: any) => `success.${key}`),
    tError: jest.fn((key: string) => `error.${key}`),
  })),
}));

// Import mocked services
const emailService = (await import("../../../../src/services/db/email/email-service.js")) as any;

// Import controller functions
const {
  getEmails,
  getEmailById,
  updateExistingEmail,
  deleteExistingEmail,
  bulkUpdateEmailsHandler,
  bulkDeleteEmailsHandler,
  searchEmailsHandler,
  getEmailStatsHandler,
} = await import("../../../../src/controllers/email/email-controller.js");

describe("Email Controller Tests", () => {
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

  describe("getEmails", () => {
    const mockEmailsData = {
      data: [
        {
          id: "email-1",
          subject: "Test Subject 1",
          from_address: "sender@example.com",
          is_read: false,
        },
        {
          id: "email-2",
          subject: "Test Subject 2",
          from_address: "another@example.com",
          is_read: true,
        },
      ],
      pagination: {
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      },
    };

    beforeEach(() => {
      emailService.getAllEmails.mockResolvedValue(mockEmailsData);
    });

    it("should retrieve all emails with default pagination", async () => {
      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith({
        filters: {
          email_account_id: undefined,
          folder: undefined,
          is_read: undefined,
          is_starred: undefined,
          label_id: undefined,
          search: undefined,
        },
        page: 1,
        limit: 50,
        sortBy: undefined,
        sortOrder: undefined,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.emails_retrieved",
        data: mockEmailsData.data,
        pagination: mockEmailsData.pagination,
      });
    });

    it("should apply email_account_id filter", async () => {
      mockReq.query = { email_account_id: "account-1" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });

    it("should apply folder filter", async () => {
      mockReq.query = { folder: "INBOX" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            folder: "INBOX",
          }),
        })
      );
    });

    it("should apply is_read filter when true", async () => {
      mockReq.query = { is_read: "true" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            is_read: true,
          }),
        })
      );
    });

    it("should apply is_starred filter when false", async () => {
      mockReq.query = { is_starred: "false" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            is_starred: false,
          }),
        })
      );
    });

    it("should apply label_id filter", async () => {
      mockReq.query = { label_id: "label-1" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            label_id: "label-1",
          }),
        })
      );
    });

    it("should apply search filter", async () => {
      mockReq.query = { search: "important" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            search: "important",
          }),
        })
      );
    });

    it("should apply pagination parameters", async () => {
      mockReq.query = { page: "3", limit: "20" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 3,
          limit: 20,
        })
      );
    });

    it("should limit max results to 100", async () => {
      mockReq.query = { limit: "200" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
        })
      );
    });

    it("should apply sorting parameters", async () => {
      mockReq.query = { sortBy: "received_at", sortOrder: "desc" };

      await getEmails(mockReq, mockRes, mockNext);

      expect(emailService.getAllEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          sortBy: "received_at",
          sortOrder: "desc",
        })
      );
    });
  });

  describe("getEmailById", () => {
    const mockEmail = {
      id: "email-1",
      subject: "Test Subject",
      from_address: "sender@example.com",
      body_html: "<p>Hello</p>",
      is_read: false,
    };

    beforeEach(() => {
      emailService.getEmail.mockResolvedValue(mockEmail);
    });

    it("should retrieve email by id", async () => {
      mockReq.params = { id: "email-1" };

      await getEmailById(mockReq, mockRes, mockNext);

      expect(emailService.getEmail).toHaveBeenCalledWith("email-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.email_retrieved",
        data: mockEmail,
      });
    });
  });

  describe("updateExistingEmail", () => {
    const mockUpdatedEmail = {
      id: "email-1",
      subject: "Test Subject",
      is_read: true,
      is_starred: true,
    };

    beforeEach(() => {
      emailService.updateEmail.mockResolvedValue(mockUpdatedEmail);
    });

    it("should update email with is_read", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { is_read: true };

      await updateExistingEmail(mockReq, mockRes, mockNext);

      expect(emailService.updateEmail).toHaveBeenCalledWith("email-1", { is_read: true });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.email_updated",
        data: mockUpdatedEmail,
      });
    });

    it("should update email with is_starred", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { is_starred: true };

      await updateExistingEmail(mockReq, mockRes, mockNext);

      expect(emailService.updateEmail).toHaveBeenCalledWith("email-1", { is_starred: true });
    });

    it("should update email folder", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { folder: "ARCHIVE" };

      await updateExistingEmail(mockReq, mockRes, mockNext);

      expect(emailService.updateEmail).toHaveBeenCalledWith("email-1", { folder: "ARCHIVE" });
    });
  });

  describe("deleteExistingEmail", () => {
    beforeEach(() => {
      emailService.deleteEmail.mockResolvedValue(undefined);
    });

    it("should delete email", async () => {
      mockReq.params = { id: "email-1" };

      await deleteExistingEmail(mockReq, mockRes, mockNext);

      expect(emailService.deleteEmail).toHaveBeenCalledWith("email-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.email_deleted",
      });
    });
  });

  describe("bulkUpdateEmailsHandler", () => {
    beforeEach(() => {
      emailService.bulkUpdateEmails.mockResolvedValue(5);
    });

    it("should bulk update emails", async () => {
      mockReq.body = {
        ids: ["email-1", "email-2", "email-3", "email-4", "email-5"],
        is_read: true,
      };

      await bulkUpdateEmailsHandler(mockReq, mockRes, mockNext);

      expect(emailService.bulkUpdateEmails).toHaveBeenCalledWith(
        ["email-1", "email-2", "email-3", "email-4", "email-5"],
        { is_read: true }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.emails_updated",
        data: { updatedCount: 5 },
      });
    });

    it("should bulk update emails to different folder", async () => {
      mockReq.body = {
        ids: ["email-1", "email-2"],
        folder: "TRASH",
      };

      await bulkUpdateEmailsHandler(mockReq, mockRes, mockNext);

      expect(emailService.bulkUpdateEmails).toHaveBeenCalledWith(
        ["email-1", "email-2"],
        { folder: "TRASH" }
      );
    });
  });

  describe("bulkDeleteEmailsHandler", () => {
    beforeEach(() => {
      emailService.bulkDeleteEmails.mockResolvedValue(3);
    });

    it("should bulk delete emails", async () => {
      mockReq.body = { ids: ["email-1", "email-2", "email-3"] };

      await bulkDeleteEmailsHandler(mockReq, mockRes, mockNext);

      expect(emailService.bulkDeleteEmails).toHaveBeenCalledWith([
        "email-1",
        "email-2",
        "email-3",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.emails_deleted",
        data: { deletedCount: 3 },
      });
    });
  });

  describe("searchEmailsHandler", () => {
    const mockSearchResults = {
      data: [
        {
          id: "email-1",
          subject: "Meeting Notes",
          from_address: "colleague@example.com",
        },
      ],
      pagination: {
        page: 1,
        limit: 50,
        total: 1,
        totalPages: 1,
      },
    };

    beforeEach(() => {
      emailService.searchEmails.mockResolvedValue(mockSearchResults);
    });

    it("should search emails with query", async () => {
      mockReq.query = { q: "meeting", email_account_id: "account-1" };

      await searchEmailsHandler(mockReq, mockRes, mockNext);

      expect(emailService.searchEmails).toHaveBeenCalledWith({
        email_account_id: "account-1",
        query: "meeting",
        page: 1,
        limit: 50,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.search_completed",
        data: mockSearchResults.data,
        pagination: mockSearchResults.pagination,
      });
    });

    it("should apply pagination to search", async () => {
      mockReq.query = { q: "invoice", page: "2", limit: "25" };

      await searchEmailsHandler(mockReq, mockRes, mockNext);

      expect(emailService.searchEmails).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          limit: 25,
        })
      );
    });
  });

  describe("getEmailStatsHandler", () => {
    const mockStats = {
      inbox: 150,
      unread: 25,
      starred: 10,
      sent: 75,
      drafts: 5,
      trash: 12,
      spam: 3,
    };

    beforeEach(() => {
      emailService.getEmailStats.mockResolvedValue(mockStats);
    });

    it("should get email statistics for an email account", async () => {
      mockReq.query = { email_account_id: "account-1" };

      await getEmailStatsHandler(mockReq, mockRes, mockNext);

      expect(emailService.getEmailStats).toHaveBeenCalledWith("account-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.email.stats_retrieved",
        data: mockStats,
      });
    });

    it("should return 400 when email_account_id is missing", async () => {
      mockReq.query = {};

      await getEmailStatsHandler(mockReq, mockRes, mockNext);

      expect(emailService.getEmailStats).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        message: "email_account_id is required",
      });
    });
  });
});
