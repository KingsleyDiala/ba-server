import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  email: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
  emailDraft: {
    count: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const {
  getAllEmails,
  getEmail,
  updateEmail,
  deleteEmail,
  bulkUpdateEmails,
  bulkDeleteEmails,
  searchEmails,
  getEmailStats,
  checkEmailExists,
} = await import("../../../../../src/services/db/email/email-service.js");

const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Email Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getAllEmails", () => {
    const mockEmails = [
      {
        id: "email-1",
        subject: "Test Subject 1",
        from_address: "sender@example.com",
        is_read: false,
        labels: [{ label: { id: "label-1", name: "Important" } }],
        attachments: [],
      },
      {
        id: "email-2",
        subject: "Test Subject 2",
        from_address: "another@example.com",
        is_read: true,
        labels: [],
        attachments: [],
      },
    ];

    beforeEach(() => {
      mockPrisma.email.findMany.mockResolvedValue(mockEmails);
      mockPrisma.email.count.mockResolvedValue(2);
    });

    it("should return all emails with pagination", async () => {
      const result = await getAllEmails();

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { received_at: "desc" },
        skip: 0,
        take: 50,
      });
      expect(result.data.length).toBe(2);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      });
    });

    it("should apply email_account_id filter", async () => {
      await getAllEmails({
        filters: { email_account_id: "account-1" },
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });

    it("should apply folder filter", async () => {
      await getAllEmails({
        filters: { folder: "INBOX" },
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            folder: "INBOX",
          }),
        })
      );
    });

    it("should apply is_read filter", async () => {
      await getAllEmails({
        filters: { is_read: false },
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_read: false,
          }),
        })
      );
    });

    it("should apply is_starred filter", async () => {
      await getAllEmails({
        filters: { is_starred: true },
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_starred: true,
          }),
        })
      );
    });

    it("should apply label_id filter", async () => {
      await getAllEmails({
        filters: { label_id: "label-1" },
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            labels: { some: { label_id: "label-1" } },
          }),
        })
      );
    });

    it("should apply search filter", async () => {
      await getAllEmails({
        filters: { search: "important" },
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { subject: { contains: "important", mode: "insensitive" } },
              { from_address: { contains: "important", mode: "insensitive" } },
            ]),
          }),
        })
      );
    });

    it("should apply pagination parameters", async () => {
      await getAllEmails({
        page: 2,
        limit: 25,
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 25,
          take: 25,
        })
      );
    });

    it("should apply sorting parameters", async () => {
      await getAllEmails({
        sortBy: "subject",
        sortOrder: "asc",
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { subject: "asc" },
        })
      );
    });

    it("should transform labels to flat array", async () => {
      const result = await getAllEmails();

      expect(result.data[0].labels).toEqual([{ id: "label-1", name: "Important" }]);
    });
  });

  describe("getEmail", () => {
    const mockEmail = {
      id: "email-1",
      subject: "Test Subject",
      from_address: "sender@example.com",
      body_html: "<p>Hello</p>",
      labels: [{ label: { id: "label-1", name: "Important" } }],
    };

    beforeEach(() => {
      mockPrisma.email.findFirst.mockResolvedValue(mockEmail);
    });

    it("should throw BadRequestError if no ID provided", async () => {
      await expect(getEmail("")).rejects.toThrow(BadRequestError);
    });

    it("should return email by ID with transformed labels", async () => {
      const result = await getEmail("email-1");

      expect(mockPrisma.email.findFirst).toHaveBeenCalledWith({
        where: { id: "email-1", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result.labels).toEqual([{ id: "label-1", name: "Important" }]);
    });

    it("should throw NotFoundError if email does not exist", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      await expect(getEmail("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("updateEmail", () => {
    const mockUpdatedEmail = {
      id: "email-1",
      is_read: true,
      is_starred: true,
      labels: [],
    };

    beforeEach(() => {
      mockPrisma.email.findFirst.mockResolvedValue({ id: "email-1" });
      mockPrisma.email.update.mockResolvedValue(mockUpdatedEmail);
      mockPrisma.email.findUnique.mockResolvedValue(mockUpdatedEmail);
    });

    it("should throw NotFoundError if email does not exist", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      await expect(updateEmail("nonexistent", { is_read: true })).rejects.toThrow(
        NotFoundError
      );
    });

    it("should update is_read status", async () => {
      await updateEmail("email-1", { is_read: true });

      expect(mockPrisma.email.update).toHaveBeenCalledWith({
        where: { id: "email-1" },
        data: { is_read: true },
        include: expect.any(Object),
      });
    });

    it("should update is_starred status", async () => {
      await updateEmail("email-1", { is_starred: true });

      expect(mockPrisma.email.update).toHaveBeenCalledWith({
        where: { id: "email-1" },
        data: { is_starred: true },
        include: expect.any(Object),
      });
    });

    it("should update is_flagged status", async () => {
      await updateEmail("email-1", { is_flagged: true });

      expect(mockPrisma.email.update).toHaveBeenCalledWith({
        where: { id: "email-1" },
        data: { is_flagged: true },
        include: expect.any(Object),
      });
    });

    it("should update folder", async () => {
      await updateEmail("email-1", { folder: "ARCHIVE" });

      expect(mockPrisma.email.update).toHaveBeenCalledWith({
        where: { id: "email-1" },
        data: { folder: "ARCHIVE" },
        include: expect.any(Object),
      });
    });

    it("should update multiple fields", async () => {
      await updateEmail("email-1", {
        is_read: true,
        is_starred: true,
        folder: "TRASH",
      });

      expect(mockPrisma.email.update).toHaveBeenCalledWith({
        where: { id: "email-1" },
        data: {
          is_read: true,
          is_starred: true,
          folder: "TRASH",
        },
        include: expect.any(Object),
      });
    });
  });

  describe("deleteEmail", () => {
    beforeEach(() => {
      mockPrisma.email.findFirst.mockResolvedValue({ id: "email-1" });
      mockPrisma.email.update.mockResolvedValue({});
    });

    it("should throw NotFoundError if email does not exist", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      await expect(deleteEmail("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should soft delete email", async () => {
      await deleteEmail("email-1");

      expect(mockPrisma.email.update).toHaveBeenCalledWith({
        where: { id: "email-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });
  });

  describe("bulkUpdateEmails", () => {
    beforeEach(() => {
      mockPrisma.email.findMany.mockResolvedValue([
        { id: "email-1" },
        { id: "email-2" },
      ]);
      mockPrisma.email.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should throw BadRequestError if ids is empty", async () => {
      await expect(bulkUpdateEmails([], { is_read: true })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw NotFoundError if some emails do not exist", async () => {
      mockPrisma.email.findMany.mockResolvedValue([{ id: "email-1" }]);

      await expect(
        bulkUpdateEmails(["email-1", "nonexistent"], { is_read: true })
      ).rejects.toThrow(NotFoundError);
    });

    it("should bulk update emails", async () => {
      const result = await bulkUpdateEmails(["email-1", "email-2"], {
        is_read: true,
      });

      expect(mockPrisma.email.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["email-1", "email-2"] }, deleted_at: null },
        data: { is_read: true },
      });
      expect(result).toBe(2);
    });

    it("should bulk update multiple fields", async () => {
      await bulkUpdateEmails(["email-1", "email-2"], {
        is_read: true,
        folder: "ARCHIVE",
      });

      expect(mockPrisma.email.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["email-1", "email-2"] }, deleted_at: null },
        data: {
          is_read: true,
          folder: "ARCHIVE",
        },
      });
    });
  });

  describe("bulkDeleteEmails", () => {
    beforeEach(() => {
      mockPrisma.email.updateMany.mockResolvedValue({ count: 3 });
    });

    it("should throw BadRequestError if ids is empty", async () => {
      await expect(bulkDeleteEmails([])).rejects.toThrow(BadRequestError);
    });

    it("should bulk soft delete emails", async () => {
      const result = await bulkDeleteEmails(["email-1", "email-2", "email-3"]);

      expect(mockPrisma.email.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["email-1", "email-2", "email-3"] }, deleted_at: null },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(3);
    });
  });

  describe("searchEmails", () => {
    const mockSearchResults = [
      {
        id: "email-1",
        subject: "Meeting Notes",
        labels: [{ label: { id: "label-1" } }],
      },
    ];

    beforeEach(() => {
      mockPrisma.email.findMany.mockResolvedValue(mockSearchResults);
      mockPrisma.email.count.mockResolvedValue(1);
    });

    it("should throw BadRequestError if query is empty", async () => {
      await expect(searchEmails({ query: "" })).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if query is whitespace only", async () => {
      await expect(searchEmails({ query: "   " })).rejects.toThrow(BadRequestError);
    });

    it("should search emails with full-text search", async () => {
      const result = await searchEmails({ query: "meeting" });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            OR: expect.arrayContaining([
              { subject: { contains: "meeting", mode: "insensitive" } },
              { from_address: { contains: "meeting", mode: "insensitive" } },
              { body_text: { contains: "meeting", mode: "insensitive" } },
            ]),
          }),
        })
      );
      expect(result.data.length).toBe(1);
    });

    it("should filter by email_account_id", async () => {
      await searchEmails({
        query: "meeting",
        email_account_id: "account-1",
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });

    it("should apply pagination", async () => {
      await searchEmails({
        query: "meeting",
        page: 2,
        limit: 10,
      });

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        })
      );
    });
  });

  describe("getEmailStats", () => {
    beforeEach(() => {
      mockPrisma.email.count
        .mockResolvedValueOnce(150) // inbox
        .mockResolvedValueOnce(25) // unread
        .mockResolvedValueOnce(10) // starred
        .mockResolvedValueOnce(75) // sent
        .mockResolvedValueOnce(12) // trash
        .mockResolvedValueOnce(3); // spam
      mockPrisma.emailDraft.count.mockResolvedValue(5);
    });

    it("should return email statistics", async () => {
      const result = await getEmailStats("account-1");

      expect(result).toEqual({
        inbox: 150,
        unread: 25,
        starred: 10,
        sent: 75,
        drafts: 5,
        trash: 12,
        spam: 3,
      });
    });

    it("should query with correct email_account_id", async () => {
      await getEmailStats("account-1");

      expect(mockPrisma.email.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });
  });

  describe("checkEmailExists", () => {
    it("should return true if email exists", async () => {
      mockPrisma.email.findFirst.mockResolvedValue({ id: "email-1" });

      const result = await checkEmailExists("email-1");

      expect(result).toBe(true);
    });

    it("should return false if email does not exist", async () => {
      mockPrisma.email.findFirst.mockResolvedValue(null);

      const result = await checkEmailExists("nonexistent");

      expect(result).toBe(false);
    });
  });
});
