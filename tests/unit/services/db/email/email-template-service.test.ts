import { jest } from "@jest/globals";

// Mock email account service
jest.unstable_mockModule("../../../../../src/services/db/email/email-account-service.js", () => ({
  __esModule: true,
  checkEmailAccountExists: jest.fn(),
}));

// Mock Prisma client
const mockPrisma = {
  emailTemplate: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Import modules after mocking
const emailAccountService = (await import(
  "../../../../../src/services/db/email/email-account-service.js"
)) as any;

const {
  getAllTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  deleteTemplates,
  getTemplateCategories,
  getTemplatesByCategory,
  duplicateTemplate,
  checkTemplateExists,
} = await import("../../../../../src/services/db/email/email-template-service.js");

const { BadRequestError, NotFoundError, ConflictError } = await import(
  "../../../../../src/middleware/appError.js"
);

describe("Email Template Service Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    emailAccountService.checkEmailAccountExists.mockResolvedValue(true);
  });

  describe("getAllTemplates", () => {
    const mockTemplates = [
      {
        id: "template-1",
        name: "Welcome Email",
        category: "onboarding",
        is_active: true,
        email_account: { id: "account-1", name: "Support" },
      },
      {
        id: "template-2",
        name: "Invoice",
        category: "billing",
        is_active: true,
        email_account: null,
      },
    ];

    beforeEach(() => {
      mockPrisma.emailTemplate.findMany.mockResolvedValue(mockTemplates);
      mockPrisma.emailTemplate.count.mockResolvedValue(2);
    });

    it("should return all templates with pagination", async () => {
      const result = await getAllTemplates();

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: expect.any(Object),
        orderBy: { name: "asc" },
        skip: 0,
        take: 50,
      });
      expect(result.data).toEqual(mockTemplates);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      });
    });

    it("should apply email_account_id filter", async () => {
      await getAllTemplates({
        filters: { email_account_id: "account-1" },
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });

    it("should apply category filter", async () => {
      await getAllTemplates({
        filters: { category: "billing" },
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            category: "billing",
          }),
        })
      );
    });

    it("should apply is_active filter", async () => {
      await getAllTemplates({
        filters: { is_active: true },
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            is_active: true,
          }),
        })
      );
    });

    it("should apply search filter", async () => {
      await getAllTemplates({
        filters: { search: "welcome" },
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { name: { contains: "welcome", mode: "insensitive" } },
              { subject: { contains: "welcome", mode: "insensitive" } },
            ]),
          }),
        })
      );
    });

    it("should include deleted templates when requested", async () => {
      await getAllTemplates({
        filters: { include_deleted: true },
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({
            deleted_at: null,
          }),
        })
      );
    });

    it("should apply pagination parameters", async () => {
      await getAllTemplates({
        page: 2,
        limit: 25,
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 25,
          take: 25,
        })
      );
    });

    it("should apply sorting parameters", async () => {
      await getAllTemplates({
        sortBy: "category",
        sortOrder: "desc",
      });

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { category: "desc" },
        })
      );
    });
  });

  describe("getTemplate", () => {
    const mockTemplate = {
      id: "template-1",
      name: "Welcome Email",
      category: "onboarding",
      subject: "Welcome!",
      body_html: "<h1>Welcome</h1>",
      is_active: true,
      email_account: { id: "account-1", name: "Support" },
    };

    beforeEach(() => {
      mockPrisma.emailTemplate.findFirst.mockResolvedValue(mockTemplate);
    });

    it("should throw BadRequestError if no ID provided", async () => {
      await expect(getTemplate("")).rejects.toThrow(BadRequestError);
    });

    it("should return template by ID", async () => {
      const result = await getTemplate("template-1");

      expect(mockPrisma.emailTemplate.findFirst).toHaveBeenCalledWith({
        where: { id: "template-1", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockTemplate);
    });

    it("should throw NotFoundError if template does not exist", async () => {
      mockPrisma.emailTemplate.findFirst.mockResolvedValue(null);

      await expect(getTemplate("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("createTemplate", () => {
    const createData = {
      email_account_id: "account-1",
      name: "New Template",
      category: "marketing",
      subject: "Check this out!",
      body_html: "<p>Hello {{name}}</p>",
    };

    const mockCreatedTemplate = {
      id: "template-new",
      ...createData,
      is_active: true,
      email_account: { id: "account-1", name: "Support" },
    };

    beforeEach(() => {
      mockPrisma.emailTemplate.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.emailTemplate.create.mockResolvedValue(mockCreatedTemplate);
    });

    it("should throw BadRequestError if name is missing", async () => {
      await expect(createTemplate({ ...createData, name: "" })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should throw BadRequestError if category is missing", async () => {
      await expect(
        createTemplate({ ...createData, category: "" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if body_html is missing", async () => {
      await expect(
        createTemplate({ ...createData, body_html: "" })
      ).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if email account does not exist", async () => {
      emailAccountService.checkEmailAccountExists.mockResolvedValue(false);

      await expect(createTemplate(createData)).rejects.toThrow(NotFoundError);
    });

    it("should throw ConflictError if template name already exists", async () => {
      mockPrisma.emailTemplate.findFirst.mockResolvedValue({ id: "existing" });

      await expect(createTemplate(createData)).rejects.toThrow(ConflictError);
    });

    it("should create template with trimmed values", async () => {
      await createTemplate({
        ...createData,
        name: "  New Template  ",
        category: "  marketing  ",
        subject: "  Subject  ",
      });

      expect(mockPrisma.emailTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "New Template",
          category: "marketing",
          subject: "Subject",
        }),
        include: expect.any(Object),
      });
    });

    it("should create global template without email_account_id", async () => {
      await createTemplate({
        name: "Global Template",
        category: "system",
        body_html: "<p>System</p>",
      });

      expect(mockPrisma.emailTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email_account_id: null,
        }),
        include: expect.any(Object),
      });
    });

    it("should default is_active to true", async () => {
      await createTemplate(createData);

      expect(mockPrisma.emailTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          is_active: true,
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("updateTemplate", () => {
    const mockExistingTemplate = {
      id: "template-1",
      email_account_id: "account-1",
    };

    const mockUpdatedTemplate = {
      id: "template-1",
      name: "Updated Template",
      category: "marketing",
    };

    beforeEach(() => {
      // Reset and set up mock to return template exists, then no duplicate
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate) // Check exists
        .mockResolvedValueOnce(null); // Check duplicate name
      mockPrisma.emailTemplate.update.mockResolvedValue(mockUpdatedTemplate);
    });

    it("should throw NotFoundError if template does not exist", async () => {
      mockPrisma.emailTemplate.findFirst.mockReset().mockResolvedValue(null);

      await expect(
        updateTemplate("nonexistent", { name: "New Name" })
      ).rejects.toThrow(NotFoundError);
    });

    it("should throw ConflictError if name already exists", async () => {
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate)
        .mockResolvedValueOnce({ id: "other-template" });

      await expect(
        updateTemplate("template-1", { name: "Existing Name" })
      ).rejects.toThrow(ConflictError);
    });

    it("should update template name", async () => {
      // Reset mock for this test
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate)
        .mockResolvedValueOnce(null);

      await updateTemplate("template-1", { name: "Updated Template" });

      expect(mockPrisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: { name: "Updated Template" },
        include: expect.any(Object),
      });
    });

    it("should update template category", async () => {
      // Reset mock for this test
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate)
        .mockResolvedValueOnce(null);

      await updateTemplate("template-1", { category: "billing" });

      expect(mockPrisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: { category: "billing" },
        include: expect.any(Object),
      });
    });

    it("should update is_active status", async () => {
      // Reset mock for this test
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate)
        .mockResolvedValueOnce(null);

      await updateTemplate("template-1", { is_active: false });

      expect(mockPrisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: { is_active: false },
        include: expect.any(Object),
      });
    });

    it("should update subject and body_html", async () => {
      // Reset mock for this test
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate)
        .mockResolvedValueOnce(null);

      await updateTemplate("template-1", {
        subject: "New Subject",
        body_html: "<p>New content</p>",
      });

      expect(mockPrisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: {
          subject: "New Subject",
          body_html: "<p>New content</p>",
        },
        include: expect.any(Object),
      });
    });

    it("should allow setting subject to null", async () => {
      // Reset mock for this test
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockExistingTemplate)
        .mockResolvedValueOnce(null);

      await updateTemplate("template-1", { subject: null });

      expect(mockPrisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: { subject: null },
        include: expect.any(Object),
      });
    });
  });

  describe("deleteTemplate", () => {
    beforeEach(() => {
      mockPrisma.emailTemplate.findFirst.mockReset().mockResolvedValue({ id: "template-1" });
      mockPrisma.emailTemplate.update.mockResolvedValue({});
    });

    it("should throw NotFoundError if template does not exist", async () => {
      mockPrisma.emailTemplate.findFirst.mockReset().mockResolvedValue(null);

      await expect(deleteTemplate("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should soft delete template", async () => {
      // Ensure findFirst returns the template (checkTemplateExists)
      mockPrisma.emailTemplate.findFirst.mockReset().mockResolvedValue({ id: "template-1" });

      await deleteTemplate("template-1");

      expect(mockPrisma.emailTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });
  });

  describe("deleteTemplates", () => {
    beforeEach(() => {
      mockPrisma.emailTemplate.findMany.mockResolvedValue([
        { id: "template-1" },
        { id: "template-2" },
      ]);
      mockPrisma.emailTemplate.updateMany.mockResolvedValue({ count: 2 });
    });

    it("should throw BadRequestError if ids is empty", async () => {
      await expect(deleteTemplates([])).rejects.toThrow(BadRequestError);
    });

    it("should throw BadRequestError if ids is not an array", async () => {
      await expect(deleteTemplates(null as any)).rejects.toThrow(BadRequestError);
    });

    it("should throw NotFoundError if some templates do not exist", async () => {
      mockPrisma.emailTemplate.findMany.mockResolvedValue([{ id: "template-1" }]);

      await expect(
        deleteTemplates(["template-1", "nonexistent"])
      ).rejects.toThrow(NotFoundError);
    });

    it("should bulk delete templates", async () => {
      const result = await deleteTemplates(["template-1", "template-2"]);

      expect(mockPrisma.emailTemplate.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ["template-1", "template-2"] } },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toBe(2);
    });
  });

  describe("getTemplateCategories", () => {
    beforeEach(() => {
      mockPrisma.emailTemplate.findMany.mockResolvedValue([
        { category: "billing" },
        { category: "marketing" },
        { category: "onboarding" },
      ]);
    });

    it("should return all unique categories", async () => {
      const result = await getTemplateCategories();

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          deleted_at: null,
          is_active: true,
        }),
        select: { category: true },
        distinct: ["category"],
        orderBy: { category: "asc" },
      });
      expect(result).toEqual(["billing", "marketing", "onboarding"]);
    });

    it("should include both account-specific and global templates when filtering by account", async () => {
      await getTemplateCategories("account-1");

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ email_account_id: "account-1" }, { email_account_id: null }],
          }),
        })
      );
    });
  });

  describe("getTemplatesByCategory", () => {
    const mockTemplates = [
      { id: "template-1", name: "Invoice", category: "billing" },
      { id: "template-2", name: "Receipt", category: "billing" },
    ];

    beforeEach(() => {
      mockPrisma.emailTemplate.findMany.mockResolvedValue(mockTemplates);
    });

    it("should return templates by category", async () => {
      const result = await getTemplatesByCategory("billing");

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith({
        where: expect.objectContaining({
          category: "billing",
          deleted_at: null,
          is_active: true,
        }),
        include: expect.any(Object),
        orderBy: { name: "asc" },
      });
      expect(result).toEqual(mockTemplates);
    });

    it("should include both account-specific and global templates when filtering by account", async () => {
      await getTemplatesByCategory("billing", "account-1");

      expect(mockPrisma.emailTemplate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [{ email_account_id: "account-1" }, { email_account_id: null }],
          }),
        })
      );
    });
  });

  describe("duplicateTemplate", () => {
    const mockTemplate = {
      id: "template-1",
      name: "Original Template",
      category: "marketing",
      subject: "Subject",
      body_html: "<p>Content</p>",
      email_account_id: "account-1",
      email_account: { id: "account-1", name: "Support" },
    };

    const mockDuplicatedTemplate = {
      id: "template-copy",
      name: "Original Template (Copy)",
      category: "marketing",
      subject: "Subject",
      body_html: "<p>Content</p>",
      is_active: false,
    };

    beforeEach(() => {
      mockPrisma.emailTemplate.findFirst
        .mockResolvedValueOnce(mockTemplate) // Get original
        .mockResolvedValueOnce(null); // Check duplicate name
      mockPrisma.emailTemplate.create.mockResolvedValue(mockDuplicatedTemplate);
    });

    it("should throw NotFoundError if original template does not exist", async () => {
      mockPrisma.emailTemplate.findFirst.mockReset().mockResolvedValue(null);

      await expect(duplicateTemplate("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should duplicate template with default name", async () => {
      const result = await duplicateTemplate("template-1");

      expect(mockPrisma.emailTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "Original Template (Copy)",
          category: "marketing",
          subject: "Subject",
          body_html: "<p>Content</p>",
          email_account_id: "account-1",
          is_active: false,
        }),
        include: expect.any(Object),
      });
      expect(result).toEqual(mockDuplicatedTemplate);
    });

    it("should duplicate template with custom name", async () => {
      await duplicateTemplate("template-1", "My Custom Copy");

      expect(mockPrisma.emailTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: "My Custom Copy",
        }),
        include: expect.any(Object),
      });
    });

    it("should throw ConflictError if duplicate name already exists", async () => {
      mockPrisma.emailTemplate.findFirst
        .mockReset()
        .mockResolvedValueOnce(mockTemplate)
        .mockResolvedValueOnce({ id: "existing" });

      await expect(duplicateTemplate("template-1")).rejects.toThrow(ConflictError);
    });

    it("should create duplicate as inactive", async () => {
      await duplicateTemplate("template-1");

      expect(mockPrisma.emailTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          is_active: false,
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("checkTemplateExists", () => {
    it("should return true if template exists", async () => {
      mockPrisma.emailTemplate.findFirst.mockResolvedValue({ id: "template-1" });

      const result = await checkTemplateExists("template-1");

      expect(result).toBe(true);
    });

    it("should return false if template does not exist", async () => {
      mockPrisma.emailTemplate.findFirst.mockResolvedValue(null);

      const result = await checkTemplateExists("nonexistent");

      expect(result).toBe(false);
    });
  });
});
