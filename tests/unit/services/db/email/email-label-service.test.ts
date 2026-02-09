import { jest } from "@jest/globals";

// Mock email account service
jest.unstable_mockModule("../../../../../src/services/db/email/email-account-service.js", () => ({
  __esModule: true,
  checkEmailAccountExists: jest.fn(),
}));

// Mock email service
jest.unstable_mockModule("../../../../../src/services/db/email/email-service.js", () => ({
  __esModule: true,
  checkEmailExists: jest.fn(),
}));

// Mock IMAP service to prevent real IMAP calls during tests
jest.unstable_mockModule("../../../../../src/services/email/imap-service.js", () => ({
  __esModule: true,
  addImapKeywords: jest.fn().mockResolvedValue({ success: true }),
  removeImapKeywords: jest.fn().mockResolvedValue({ success: true }),
  updateImapKeyword: jest.fn().mockResolvedValue({ success: true }),
  batchUpdateImapKeywords: jest.fn().mockResolvedValue({ success: true, results: [] }),
}));

// Mock Prisma client
const mockPrisma = {
  emailLabel: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  emailLabelAssignment: {
    findMany: jest.fn(),
    createMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  email: {
    findMany: jest.fn(),
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const emailAccountService = (await import(
  "../../../../../src/services/db/email/email-account-service.js"
)) as any;
const emailServiceModule = (await import(
  "../../../../../src/services/db/email/email-service.js"
)) as any;

const {
  getAllLabels,
  getLabel,
  createLabel,
  updateLabel,
  deleteLabel,
  deleteLabels,
  assignLabelsToEmail,
  removeLabelsFromEmail,
  setEmailLabels,
  getEmailsByLabel,
  checkLabelExists,
} = await import("../../../../../src/services/db/email/email-label-service.js");

const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Email Label Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    emailAccountService.checkEmailAccountExists.mockResolvedValue(true);
    emailServiceModule.checkEmailExists.mockResolvedValue(true);
  });

  describe("getAllLabels", () => {
    const mockLabels = [
      { id: "label-1", name: "Important", color: "#FF0000", _count: { assignments: 5 } },
      { id: "label-2", name: "Work", color: "#00FF00", _count: { assignments: 10 } },
    ];

    beforeEach(() => {
      mockPrisma.emailLabel.findMany.mockResolvedValue(mockLabels);
    });

    it("should return all labels with email counts", async () => {
      const result = await getAllLabels();

      expect(mockPrisma.emailLabel.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { name: "asc" },
      });
      expect(result).toEqual([
        { id: "label-1", name: "Important", color: "#FF0000", emailCount: 5, _count: undefined },
        { id: "label-2", name: "Work", color: "#00FF00", emailCount: 10, _count: undefined },
      ]);
    });

    it("should apply email_account_id filter", async () => {
      await getAllLabels({ email_account_id: "account-1" });

      expect(mockPrisma.emailLabel.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });

    it("should apply search filter", async () => {
      await getAllLabels({ search: "important" });

      expect(mockPrisma.emailLabel.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: "important", mode: "insensitive" },
          }),
        })
      );
    });

    it("should include deleted labels when requested", async () => {
      await getAllLabels({ include_deleted: true });

      expect(mockPrisma.emailLabel.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });
  });

  describe("getLabel", () => {
    const mockLabel = {
      id: "label-1",
      name: "Important",
      color: "#FF0000",
      email_account: { id: "account-1", name: "Support" },
      _count: { assignments: 5 },
    };

    beforeEach(() => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue(mockLabel);
    });

    it("should throw BadRequestError if no ID provided", async () => {
      await expect(getLabel("")).rejects.toThrow(BadRequestError);
    });

    it("should return label by ID with email count", async () => {
      const result = await getLabel("label-1");

      expect(mockPrisma.emailLabel.findFirst).toHaveBeenCalledWith({
        where: { id: "label-1", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result.emailCount).toBe(5);
    });

    it("should throw NotFoundError if label does not exist", async () => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue(null);

      await expect(getLabel("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("createLabel", () => {
    const createData = {
      email_account_id: "account-1",
      name: "Urgent",
      color: "#FF5733",
    };

    const mockCreatedLabel = {
      id: "label-new",
      ...createData,
      email_account: { id: "account-1", name: "Support" },
    };

    beforeEach(() => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.emailLabel.create.mockResolvedValue(mockCreatedLabel);
    });

    it("should throw BadRequestError if email_account_id is missing", async () => {
      await expect(
        createLabel({ ...createData, email_account_id: "" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if name is missing", async () => {
      await expect(createLabel({ ...createData, name: "" })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw BadRequestError if color is missing", async () => {
      await expect(createLabel({ ...createData, color: "" })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw BadRequestError if color format is invalid", async () => {
      await expect(
        createLabel({ ...createData, color: "invalid" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if email account does not exist", async () => {
      emailAccountService.checkEmailAccountExists.mockResolvedValue(false);

      await expect(createLabel(createData)).rejects.toThrow(NotFoundError);
    });

    it("should throw ConflictError if label name already exists", async () => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue({ id: "existing" });

      await expect(createLabel(createData)).rejects.toThrow(ConflictError);
    });

    it("should create label with uppercase color", async () => {
      await createLabel({ ...createData, color: "#ff5733" });

      expect(mockPrisma.emailLabel.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          color: "#FF5733",
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("updateLabel", () => {
    const mockExistingLabel = {
      id: "label-1",
      email_account_id: "account-1",
      name: "Important",
    };

    const mockUpdatedLabel = {
      id: "label-1",
      name: "Very Important",
      color: "#FF0000",
    };

    beforeEach(() => {
      mockPrisma.emailLabel.findFirst
        .mockResolvedValueOnce(mockExistingLabel) // Check exists
        .mockResolvedValueOnce(null); // Check duplicate name
      mockPrisma.emailLabel.update.mockResolvedValue(mockUpdatedLabel);
      // Mock for getting emails with this label (for IMAP sync)
      mockPrisma.emailLabelAssignment.findMany.mockResolvedValue([]);
    });

    it("should throw NotFoundError if label does not exist", async () => {
      mockPrisma.emailLabel.findFirst.mockReset().mockResolvedValue(null);

      await expect(
        updateLabel("nonexistent", { name: "New Name" })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw BadRequestError if color format is invalid", async () => {
      await expect(
        updateLabel("label-1", { color: "invalid" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw ConflictError if name already exists", async () => {
      mockPrisma.emailLabel.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingLabel)
        .mockResolvedValueOnce({ id: "other-label" });

      await expect(
        updateLabel("label-1", { name: "Existing Name" })
      ).rejects.toThrow(ConflictError);
    });

    it("should update label name", async () => {
      await updateLabel("label-1", { name: "Very Important" });

      expect(mockPrisma.emailLabel.update).toHaveBeenCalledWith({
        where: { id: "label-1" },
        data: { name: "Very Important" },
        include: expect.any(Object),
      });
    });

    it("should update label color in uppercase", async () => {
      await updateLabel("label-1", { color: "#0000ff" });

      expect(mockPrisma.emailLabel.update).toHaveBeenCalledWith({
        where: { id: "label-1" },
        data: { color: "#0000FF" },
        include: expect.any(Object),
      });
    });
  });

  describe("deleteLabel", () => {
    beforeEach(() => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue({ id: "label-1" });
      mockPrisma.emailLabel.findUnique.mockResolvedValue({ id: "label-1", name: "Important" });
      mockPrisma.emailLabelAssignment.findMany.mockResolvedValue([]);
      mockPrisma.$transaction.mockImplementation(async (callback: any) => {
        return callback({
          emailLabel: { update: jest.fn() },
          emailLabelAssignment: { deleteMany: jest.fn() },
        });
      });
    });

    it("should throw NotFoundError if label does not exist", async () => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue(null);

      await expect(deleteLabel("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should soft delete label and remove assignments", async () => {
      await deleteLabel("label-1");

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });
  });

  describe("deleteLabels", () => {
    beforeEach(() => {
      mockPrisma.emailLabel.findMany.mockResolvedValue([
        { id: "label-1" },
        { id: "label-2" },
      ]);
      mockPrisma.emailLabelAssignment.deleteMany.mockResolvedValue({ count: 5 });
      mockPrisma.emailLabel.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should throw BadRequestError if ids is empty", async () => {
      await expect(deleteLabels([])).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if ids is not an array", async () => {
      await expect(deleteLabels(null as any)).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if some labels do not exist", async () => {
      mockPrisma.emailLabel.findMany.mockResolvedValue([{ id: "label-1" }]);

      await expect(deleteLabels(["label-1", "nonexistent"])).rejects.toThrow(
        NotFoundError
      );
    });

    it("should bulk delete labels", async () => {
      const result = await deleteLabels(["label-1", "label-2"]);

      expect(mockPrisma.emailLabelAssignment.deleteMany).toHaveBeenCalledWith({
        where: { label_id: { in: ["label-1", "label-2"] } },
      });
      expect(mockPrisma.emailLabel.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["label-1", "label-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(2);
    });
  });

  describe("assignLabelsToEmail", () => {
    beforeEach(() => {
      mockPrisma.emailLabel.findMany.mockResolvedValue([
        { id: "label-1" },
        { id: "label-2" },
      ]);
      mockPrisma.emailLabelAssignment.findMany.mockResolvedValue([]);
      mockPrisma.emailLabelAssignment.createMany.mockResolvedValue({ count: 2 });
    });

    it("should throw NotFoundError if email does not exist", async () => {
      emailServiceModule.checkEmailExists.mockResolvedValue(false);

      await expect(
        assignLabelsToEmail("nonexistent", ["label-1"])
      ).rejects.toThrow(NotFoundError);
    });

    it("should do nothing if no labels provided", async () => {
      await assignLabelsToEmail("email-1", []);

      expect(mockPrisma.emailLabelAssignment.createMany).not.toHaveBeenCalled();
    });

    it("should throw NotFoundError if some labels do not exist", async () => {
      mockPrisma.emailLabel.findMany.mockResolvedValue([{ id: "label-1" }]);

      await expect(
        assignLabelsToEmail("email-1", ["label-1", "nonexistent"])
      ).rejects.toThrow(NotFoundError);
    });

    it("should assign new labels only", async () => {
      mockPrisma.emailLabelAssignment.findMany.mockResolvedValue([
        { label_id: "label-1" },
      ]);

      await assignLabelsToEmail("email-1", ["label-1", "label-2"]);

      expect(mockPrisma.emailLabelAssignment.createMany).toHaveBeenCalledWith({
        data: [{ email_id: "email-1", label_id: "label-2" }],
        skipDuplicates: true,
      });
    });
  });

  describe("removeLabelsFromEmail", () => {
    beforeEach(() => {
      mockPrisma.emailLabelAssignment.deleteMany.mockResolvedValue({ count: 1 });
    });

    it("should remove labels from email", async () => {
      await removeLabelsFromEmail("email-1", ["label-1"]);

      expect(mockPrisma.emailLabelAssignment.deleteMany).toHaveBeenCalledWith({
        where: {
          email_id: "email-1",
          label_id: { in: ["label-1"] },
        },
      });
    });
  });

  describe("setEmailLabels", () => {
    beforeEach(() => {
      mockPrisma.emailLabel.findMany.mockResolvedValue([
        { id: "label-1" },
        { id: "label-2" },
      ]);
      mockPrisma.$transaction.mockResolvedValue([{ count: 0 }, { count: 2 }]);
    });

    it("should throw NotFoundError if email does not exist", async () => {
      emailServiceModule.checkEmailExists.mockResolvedValue(false);

      await expect(setEmailLabels("nonexistent", ["label-1"])).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw NotFoundError if some labels do not exist", async () => {
      mockPrisma.emailLabel.findMany.mockResolvedValue([{ id: "label-1" }]);

      await expect(
        setEmailLabels("email-1", ["label-1", "nonexistent"])
      ).rejects.toThrow(NotFoundError);
    });

    it("should replace all labels", async () => {
      await setEmailLabels("email-1", ["label-1", "label-2"]);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it("should allow clearing all labels", async () => {
      await setEmailLabels("email-1", []);

      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });
  });

  describe("getEmailsByLabel", () => {
    const mockEmails = [
      { id: "email-1", subject: "Test 1", labels: [{ label: { id: "label-1" } }] },
      { id: "email-2", subject: "Test 2", labels: [{ label: { id: "label-1" } }] },
    ];

    beforeEach(() => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue({ id: "label-1" });
      mockPrisma.email.findMany.mockResolvedValue(mockEmails);
      mockPrisma.email.count.mockResolvedValue(2);
    });

    it("should throw NotFoundError if label does not exist", async () => {
      mockPrisma.emailLabel.findFirst.mockResolvedValue(null);

      await expect(getEmailsByLabel("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should return emails with label", async () => {
      const result = await getEmailsByLabel("label-1");

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deleted_at: null,
            labels: { some: { label_id: "label-1" } },
          },
        })
      );
      expect(result.data.length).toBe(2);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      });
    });

    it("should apply pagination", async () => {
      await getEmailsByLabel("label-1", 2, 10);

      expect(mockPrisma.email.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        })
      );
    });
  });
});
