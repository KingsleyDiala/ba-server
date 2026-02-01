import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock email template service
jest.unstable_mockModule("../../../../src/services/db/email/email-template-service.js", () => ({
  __esModule: true,
  getAllTemplates: jest.fn(),
  getTemplate: jest.fn(),
  createTemplate: jest.fn(),
  updateTemplate: jest.fn(),
  deleteTemplate: jest.fn(),
  deleteTemplates: jest.fn(),
  getTemplateCategories: jest.fn(),
  getTemplatesByCategory: jest.fn(),
  duplicateTemplate: jest.fn(),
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
const templateService = (await import(
  "../../../../src/services/db/email/email-template-service.js"
)) as any;

// Import controller functions
const {
  getTemplates,
  getTemplateById,
  createNewTemplate,
  updateExistingTemplate,
  deleteExistingTemplate,
  bulkDeleteTemplates,
  getCategories,
  getTemplatesInCategory,
  duplicateExistingTemplate,
} = await import("../../../../src/controllers/email/email-template-controller.js");

describe("Email Template Controller Tests", () => {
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

  describe("getTemplates", () => {
    const mockTemplatesData = {
      data: [
        {
          id: "template-1",
          name: "Welcome Email",
          category: "onboarding",
          is_active: true,
        },
        {
          id: "template-2",
          name: "Invoice",
          category: "billing",
          is_active: true,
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
      templateService.getAllTemplates.mockResolvedValue(mockTemplatesData);
    });

    it("should retrieve all templates with default pagination", async () => {
      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith({
        filters: {
          email_account_id: undefined,
          category: undefined,
          is_active: undefined,
          search: undefined,
          include_deleted: false,
        },
        page: 1,
        limit: 50,
        sortBy: undefined,
        sortOrder: undefined,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.templates_retrieved",
        data: mockTemplatesData.data,
        pagination: mockTemplatesData.pagination,
      });
    });

    it("should apply email_account_id filter", async () => {
      mockReq.query = { email_account_id: "account-1" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            email_account_id: "account-1",
          }),
        })
      );
    });

    it("should apply category filter", async () => {
      mockReq.query = { category: "billing" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            category: "billing",
          }),
        })
      );
    });

    it("should apply is_active filter when true", async () => {
      mockReq.query = { is_active: "true" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            is_active: true,
          }),
        })
      );
    });

    it("should apply is_active filter when false", async () => {
      mockReq.query = { is_active: "false" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            is_active: false,
          }),
        })
      );
    });

    it("should apply search filter", async () => {
      mockReq.query = { search: "welcome" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            search: "welcome",
          }),
        })
      );
    });

    it("should apply include_deleted filter", async () => {
      mockReq.query = { include_deleted: "true" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: expect.objectContaining({
            include_deleted: true,
          }),
        })
      );
    });

    it("should apply pagination parameters", async () => {
      mockReq.query = { page: "2", limit: "25" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          limit: 25,
        })
      );
    });

    it("should limit max results to 100", async () => {
      mockReq.query = { limit: "500" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
        })
      );
    });

    it("should apply sorting parameters", async () => {
      mockReq.query = { sortBy: "name", sortOrder: "asc" };

      await getTemplates(mockReq, mockRes, mockNext);

      expect(templateService.getAllTemplates).toHaveBeenCalledWith(
        expect.objectContaining({
          sortBy: "name",
          sortOrder: "asc",
        })
      );
    });
  });

  describe("getTemplateById", () => {
    const mockTemplate = {
      id: "template-1",
      name: "Welcome Email",
      category: "onboarding",
      subject: "Welcome to our platform!",
      body_html: "<h1>Welcome!</h1>",
      is_active: true,
      email_account: { id: "account-1", name: "Support" },
    };

    beforeEach(() => {
      templateService.getTemplate.mockResolvedValue(mockTemplate);
    });

    it("should retrieve template by id", async () => {
      mockReq.params = { id: "template-1" };

      await getTemplateById(mockReq, mockRes, mockNext);

      expect(templateService.getTemplate).toHaveBeenCalledWith("template-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.template_retrieved",
        data: mockTemplate,
      });
    });
  });

  describe("createNewTemplate", () => {
    const mockCreatedTemplate = {
      id: "template-new",
      name: "New Template",
      category: "marketing",
      subject: "Check this out!",
      body_html: "<p>Hello {{name}}</p>",
      is_active: true,
    };

    beforeEach(() => {
      templateService.createTemplate.mockResolvedValue(mockCreatedTemplate);
    });

    it("should create new template", async () => {
      mockReq.body = {
        email_account_id: "account-1",
        name: "New Template",
        category: "marketing",
        subject: "Check this out!",
        body_html: "<p>Hello {{name}}</p>",
      };

      await createNewTemplate(mockReq, mockRes, mockNext);

      expect(templateService.createTemplate).toHaveBeenCalledWith({
        email_account_id: "account-1",
        name: "New Template",
        category: "marketing",
        subject: "Check this out!",
        body_html: "<p>Hello {{name}}</p>",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.template_created",
        data: mockCreatedTemplate,
      });
    });

    it("should create global template without email_account_id", async () => {
      mockReq.body = {
        name: "Global Template",
        category: "system",
        body_html: "<p>System message</p>",
      };

      await createNewTemplate(mockReq, mockRes, mockNext);

      expect(templateService.createTemplate).toHaveBeenCalledWith({
        name: "Global Template",
        category: "system",
        body_html: "<p>System message</p>",
      });
    });
  });

  describe("updateExistingTemplate", () => {
    const mockUpdatedTemplate = {
      id: "template-1",
      name: "Updated Template",
      category: "marketing",
      is_active: true,
    };

    beforeEach(() => {
      templateService.updateTemplate.mockResolvedValue(mockUpdatedTemplate);
    });

    it("should update template name", async () => {
      mockReq.params = { id: "template-1" };
      mockReq.body = { name: "Updated Template" };

      await updateExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.updateTemplate).toHaveBeenCalledWith("template-1", {
        name: "Updated Template",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.template_updated",
        data: mockUpdatedTemplate,
      });
    });

    it("should update template category", async () => {
      mockReq.params = { id: "template-1" };
      mockReq.body = { category: "billing" };

      await updateExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.updateTemplate).toHaveBeenCalledWith("template-1", {
        category: "billing",
      });
    });

    it("should update template is_active status", async () => {
      mockReq.params = { id: "template-1" };
      mockReq.body = { is_active: false };

      await updateExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.updateTemplate).toHaveBeenCalledWith("template-1", {
        is_active: false,
      });
    });

    it("should update template subject and body", async () => {
      mockReq.params = { id: "template-1" };
      mockReq.body = {
        subject: "New Subject",
        body_html: "<p>New content</p>",
      };

      await updateExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.updateTemplate).toHaveBeenCalledWith("template-1", {
        subject: "New Subject",
        body_html: "<p>New content</p>",
      });
    });
  });

  describe("deleteExistingTemplate", () => {
    beforeEach(() => {
      templateService.deleteTemplate.mockResolvedValue(undefined);
    });

    it("should delete template", async () => {
      mockReq.params = { id: "template-1" };

      await deleteExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.deleteTemplate).toHaveBeenCalledWith("template-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.template_deleted",
      });
    });
  });

  describe("bulkDeleteTemplates", () => {
    beforeEach(() => {
      templateService.deleteTemplates.mockResolvedValue(3);
    });

    it("should bulk delete templates", async () => {
      mockReq.body = { ids: ["template-1", "template-2", "template-3"] };

      await bulkDeleteTemplates(mockReq, mockRes, mockNext);

      expect(templateService.deleteTemplates).toHaveBeenCalledWith([
        "template-1",
        "template-2",
        "template-3",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.templates_deleted",
        data: { deletedCount: 3 },
      });
    });
  });

  describe("getCategories", () => {
    const mockCategories = ["billing", "marketing", "onboarding", "system"];

    beforeEach(() => {
      templateService.getTemplateCategories.mockResolvedValue(mockCategories);
    });

    it("should get all template categories", async () => {
      await getCategories(mockReq, mockRes, mockNext);

      expect(templateService.getTemplateCategories).toHaveBeenCalledWith(undefined);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.categories_retrieved",
        data: mockCategories,
      });
    });

    it("should filter categories by email_account_id", async () => {
      mockReq.query = { email_account_id: "account-1" };

      await getCategories(mockReq, mockRes, mockNext);

      expect(templateService.getTemplateCategories).toHaveBeenCalledWith("account-1");
    });
  });

  describe("getTemplatesInCategory", () => {
    const mockTemplates = [
      { id: "template-1", name: "Invoice", category: "billing" },
      { id: "template-2", name: "Receipt", category: "billing" },
    ];

    beforeEach(() => {
      templateService.getTemplatesByCategory.mockResolvedValue(mockTemplates);
    });

    it("should get templates by category", async () => {
      mockReq.params = { category: "billing" };

      await getTemplatesInCategory(mockReq, mockRes, mockNext);

      expect(templateService.getTemplatesByCategory).toHaveBeenCalledWith(
        "billing",
        undefined
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.templates_retrieved",
        data: mockTemplates,
      });
    });

    it("should filter by email_account_id", async () => {
      mockReq.params = { category: "billing" };
      mockReq.query = { email_account_id: "account-1" };

      await getTemplatesInCategory(mockReq, mockRes, mockNext);

      expect(templateService.getTemplatesByCategory).toHaveBeenCalledWith(
        "billing",
        "account-1"
      );
    });
  });

  describe("duplicateExistingTemplate", () => {
    const mockDuplicatedTemplate = {
      id: "template-copy",
      name: "Welcome Email (Copy)",
      category: "onboarding",
      is_active: false,
    };

    beforeEach(() => {
      templateService.duplicateTemplate.mockResolvedValue(mockDuplicatedTemplate);
    });

    it("should duplicate template with default name", async () => {
      mockReq.params = { id: "template-1" };
      mockReq.body = {};

      await duplicateExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.duplicateTemplate).toHaveBeenCalledWith(
        "template-1",
        undefined
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailTemplate.template_duplicated",
        data: mockDuplicatedTemplate,
      });
    });

    it("should duplicate template with custom name", async () => {
      mockReq.params = { id: "template-1" };
      mockReq.body = { new_name: "My Custom Template" };

      await duplicateExistingTemplate(mockReq, mockRes, mockNext);

      expect(templateService.duplicateTemplate).toHaveBeenCalledWith(
        "template-1",
        "My Custom Template"
      );
    });
  });
});
