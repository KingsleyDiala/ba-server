import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn((fn) => fn),
}));

// Mock email label service
jest.unstable_mockModule("../../../../src/services/db/email/email-label-service.js", () => ({
  __esModule: true,
  getAllLabels: jest.fn(),
  getLabel: jest.fn(),
  createLabel: jest.fn(),
  updateLabel: jest.fn(),
  deleteLabel: jest.fn(),
  deleteLabels: jest.fn(),
  assignLabelsToEmail: jest.fn(),
  removeLabelsFromEmail: jest.fn(),
  setEmailLabels: jest.fn(),
  getEmailsByLabel: jest.fn(),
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
const labelService = (await import(
  "../../../../src/services/db/email/email-label-service.js"
)) as any;

// Import controller functions
const {
  getLabels,
  getLabelById,
  createNewLabel,
  updateExistingLabel,
  deleteExistingLabel,
  bulkDeleteLabels,
  assignLabels,
  removeLabels,
  setLabels,
  getEmailsWithLabel,
} = await import("../../../../src/controllers/email/email-label-controller.js");

describe("Email Label Controller Tests", () => {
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

  describe("getLabels", () => {
    const mockLabels = [
      { id: "label-1", name: "Important", color: "#FF0000", emailCount: 5 },
      { id: "label-2", name: "Work", color: "#00FF00", emailCount: 10 },
    ];

    beforeEach(() => {
      labelService.getAllLabels.mockResolvedValue(mockLabels);
    });

    it("should retrieve all labels without filters", async () => {
      await getLabels(mockReq, mockRes, mockNext);

      expect(labelService.getAllLabels).toHaveBeenCalledWith({
        email_account_id: undefined,
        search: undefined,
        include_deleted: false,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.labels_retrieved",
        data: mockLabels,
      });
    });

    it("should apply email_account_id filter", async () => {
      mockReq.query = { email_account_id: "account-1" };

      await getLabels(mockReq, mockRes, mockNext);

      expect(labelService.getAllLabels).toHaveBeenCalledWith(
        expect.objectContaining({
          email_account_id: "account-1",
        })
      );
    });

    it("should apply search filter", async () => {
      mockReq.query = { search: "important" };

      await getLabels(mockReq, mockRes, mockNext);

      expect(labelService.getAllLabels).toHaveBeenCalledWith(
        expect.objectContaining({
          search: "important",
        })
      );
    });

    it("should apply include_deleted filter when true", async () => {
      mockReq.query = { include_deleted: "true" };

      await getLabels(mockReq, mockRes, mockNext);

      expect(labelService.getAllLabels).toHaveBeenCalledWith(
        expect.objectContaining({
          include_deleted: true,
        })
      );
    });
  });

  describe("getLabelById", () => {
    const mockLabel = {
      id: "label-1",
      name: "Important",
      color: "#FF0000",
      email_account: { id: "account-1", name: "Support" },
      emailCount: 5,
    };

    beforeEach(() => {
      labelService.getLabel.mockResolvedValue(mockLabel);
    });

    it("should retrieve label by id", async () => {
      mockReq.params = { id: "label-1" };

      await getLabelById(mockReq, mockRes, mockNext);

      expect(labelService.getLabel).toHaveBeenCalledWith("label-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.label_retrieved",
        data: mockLabel,
      });
    });
  });

  describe("createNewLabel", () => {
    const mockCreatedLabel = {
      id: "label-new",
      name: "Urgent",
      color: "#FF5733",
      email_account: { id: "account-1", name: "Support" },
    };

    beforeEach(() => {
      labelService.createLabel.mockResolvedValue(mockCreatedLabel);
    });

    it("should create new label", async () => {
      mockReq.body = {
        email_account_id: "account-1",
        name: "Urgent",
        color: "#FF5733",
      };

      await createNewLabel(mockReq, mockRes, mockNext);

      expect(labelService.createLabel).toHaveBeenCalledWith({
        email_account_id: "account-1",
        name: "Urgent",
        color: "#FF5733",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.label_created",
        data: mockCreatedLabel,
      });
    });
  });

  describe("updateExistingLabel", () => {
    const mockUpdatedLabel = {
      id: "label-1",
      name: "Very Important",
      color: "#FF0000",
    };

    beforeEach(() => {
      labelService.updateLabel.mockResolvedValue(mockUpdatedLabel);
    });

    it("should update label name", async () => {
      mockReq.params = { id: "label-1" };
      mockReq.body = { name: "Very Important" };

      await updateExistingLabel(mockReq, mockRes, mockNext);

      expect(labelService.updateLabel).toHaveBeenCalledWith("label-1", {
        name: "Very Important",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.label_updated",
        data: mockUpdatedLabel,
      });
    });

    it("should update label color", async () => {
      mockReq.params = { id: "label-1" };
      mockReq.body = { color: "#0000FF" };

      await updateExistingLabel(mockReq, mockRes, mockNext);

      expect(labelService.updateLabel).toHaveBeenCalledWith("label-1", {
        color: "#0000FF",
      });
    });
  });

  describe("deleteExistingLabel", () => {
    beforeEach(() => {
      labelService.deleteLabel.mockResolvedValue(undefined);
    });

    it("should delete label", async () => {
      mockReq.params = { id: "label-1" };

      await deleteExistingLabel(mockReq, mockRes, mockNext);

      expect(labelService.deleteLabel).toHaveBeenCalledWith("label-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.label_deleted",
      });
    });
  });

  describe("bulkDeleteLabels", () => {
    beforeEach(() => {
      labelService.deleteLabels.mockResolvedValue(3);
    });

    it("should bulk delete labels", async () => {
      mockReq.body = { ids: ["label-1", "label-2", "label-3"] };

      await bulkDeleteLabels(mockReq, mockRes, mockNext);

      expect(labelService.deleteLabels).toHaveBeenCalledWith([
        "label-1",
        "label-2",
        "label-3",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.labels_deleted",
        data: { deletedCount: 3 },
      });
    });
  });

  describe("assignLabels", () => {
    beforeEach(() => {
      labelService.assignLabelsToEmail.mockResolvedValue(undefined);
    });

    it("should assign labels to email", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { label_ids: ["label-1", "label-2"] };

      await assignLabels(mockReq, mockRes, mockNext);

      expect(labelService.assignLabelsToEmail).toHaveBeenCalledWith("email-1", [
        "label-1",
        "label-2",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.labels_assigned",
      });
    });
  });

  describe("removeLabels", () => {
    beforeEach(() => {
      labelService.removeLabelsFromEmail.mockResolvedValue(undefined);
    });

    it("should remove labels from email", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { label_ids: ["label-1"] };

      await removeLabels(mockReq, mockRes, mockNext);

      expect(labelService.removeLabelsFromEmail).toHaveBeenCalledWith("email-1", [
        "label-1",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.labels_removed",
      });
    });
  });

  describe("setLabels", () => {
    beforeEach(() => {
      labelService.setEmailLabels.mockResolvedValue(undefined);
    });

    it("should set labels for email (replace all)", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { label_ids: ["label-3", "label-4"] };

      await setLabels(mockReq, mockRes, mockNext);

      expect(labelService.setEmailLabels).toHaveBeenCalledWith("email-1", [
        "label-3",
        "label-4",
      ]);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.labels_updated",
      });
    });

    it("should clear all labels when empty array provided", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = { label_ids: [] };

      await setLabels(mockReq, mockRes, mockNext);

      expect(labelService.setEmailLabels).toHaveBeenCalledWith("email-1", []);
    });

    it("should handle undefined label_ids gracefully", async () => {
      mockReq.params = { id: "email-1" };
      mockReq.body = {};

      await setLabels(mockReq, mockRes, mockNext);

      expect(labelService.setEmailLabels).toHaveBeenCalledWith("email-1", []);
    });
  });

  describe("getEmailsWithLabel", () => {
    const mockEmailsResult = {
      data: [
        { id: "email-1", subject: "Labeled Email 1" },
        { id: "email-2", subject: "Labeled Email 2" },
      ],
      pagination: {
        page: 1,
        limit: 50,
        total: 2,
        totalPages: 1,
      },
    };

    beforeEach(() => {
      labelService.getEmailsByLabel.mockResolvedValue(mockEmailsResult);
    });

    it("should get emails by label with default pagination", async () => {
      mockReq.params = { id: "label-1" };

      await getEmailsWithLabel(mockReq, mockRes, mockNext);

      expect(labelService.getEmailsByLabel).toHaveBeenCalledWith("label-1", 1, 50);
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "success.emailLabel.emails_retrieved",
        data: mockEmailsResult.data,
        pagination: mockEmailsResult.pagination,
      });
    });

    it("should apply pagination parameters", async () => {
      mockReq.params = { id: "label-1" };
      mockReq.query = { page: "2", limit: "25" };

      await getEmailsWithLabel(mockReq, mockRes, mockNext);

      expect(labelService.getEmailsByLabel).toHaveBeenCalledWith("label-1", 2, 25);
    });

    it("should limit max results to 100", async () => {
      mockReq.params = { id: "label-1" };
      mockReq.query = { limit: "500" };

      await getEmailsWithLabel(mockReq, mockRes, mockNext);

      expect(labelService.getEmailsByLabel).toHaveBeenCalledWith("label-1", 1, 100);
    });
  });
});
