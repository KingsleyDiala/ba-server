import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock cost estimate service
jest.unstable_mockModule("../../../src/services/db/fahrschule/cost-estimate-service.js", () => ({
  __esModule: true,
  createCostEstimate: jest.fn(),
  getCostEstimate: jest.fn(),
  listCostEstimates: jest.fn(),
  updateCostEstimate: jest.fn(),
  deleteCostEstimate: jest.fn(),
  generateCostEstimatePdf: jest.fn(),
  getCostEstimatePdfUrl: jest.fn(),
  markCostEstimateAsSent: jest.fn(),
  getConversionData: jest.fn(),
}));

// Mock email service
jest.unstable_mockModule("../../../src/services/email/cost-estimate-email-service.js", () => ({
  __esModule: true,
  sendCostEstimateEmail: jest.fn(),
}));

// Mock translation helper
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({
    costEstimate: {
      costEstimatesRetrieved: () => "Cost estimates retrieved successfully",
      costEstimateRetrieved: () => "Cost estimate retrieved successfully",
      costEstimateCreated: () => "Cost estimate created successfully",
      costEstimateUpdated: () => "Cost estimate updated successfully",
      costEstimateDeleted: () => "Cost estimate deleted successfully",
      pdfGenerated: () => "PDF generated successfully",
      pdfRetrieved: () => "PDF retrieved successfully",
      emailSent: () => "Email sent successfully",
      conversionDataRetrieved: () => "Conversion data retrieved successfully",
    },
    error: {
      costEstimate: {
        emailRequired: () => "Email is required",
      },
    },
  })),
}));

// Import mocked services
const costEstimateService = (await import(
  "../../../src/services/db/fahrschule/cost-estimate-service.js"
)) as any;
const emailService = (await import(
  "../../../src/services/email/cost-estimate-email-service.js"
)) as any;

// Import controller functions
const {
  getCostEstimates,
  getCostEstimateById,
  createNewCostEstimate,
  updateExistingCostEstimate,
  deleteCostEstimateById,
  generatePdf,
  getPdf,
  sendByEmail,
  getConversion,
} = await import("../../../src/controllers/cost-estimate-controller.js");

describe("Cost Estimate Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      headers: {
        "accept-language": "en",
      },
      account: { id: "account-1" },
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getCostEstimates", () => {
    const mockCostEstimates = {
      data: [
        {
          id: "ce-1",
          estimate_number: 1,
          recipient_name: "John Doe",
          status: "DRAFT",
          total_amount: 1500.0,
        },
        {
          id: "ce-2",
          estimate_number: 2,
          recipient_name: "Jane Smith",
          status: "SENT",
          total_amount: 2000.0,
        },
      ],
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
    };

    it("should get all cost estimates with pagination", async () => {
      mockReq.query = { page: "1", limit: "20" };
      costEstimateService.listCostEstimates.mockResolvedValue(mockCostEstimates);

      await getCostEstimates(mockReq, mockRes, mockNext);

      expect(costEstimateService.listCostEstimates).toHaveBeenCalledWith({
        filters: {
          status: undefined,
          type: undefined,
          student_id: undefined,
          search: undefined,
          from_date: undefined,
          to_date: undefined,
        },
        page: 1,
        limit: 20,
        sortBy: undefined,
        sortOrder: undefined,
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cost estimates retrieved successfully",
        data: mockCostEstimates.data,
        pagination: {
          total: 2,
          page: 1,
          limit: 20,
          totalPages: 1,
        },
      });
    });

    it("should apply filters from query parameters", async () => {
      mockReq.query = {
        status: "SENT",
        search: "John",
        from_date: "2024-01-01",
        to_date: "2024-12-31",
      };
      costEstimateService.listCostEstimates.mockResolvedValue(mockCostEstimates);

      await getCostEstimates(mockReq, mockRes, mockNext);

      expect(costEstimateService.listCostEstimates).toHaveBeenCalledWith({
        filters: {
          status: "SENT",
          type: undefined,
          student_id: undefined,
          search: "John",
          from_date: expect.any(Date),
          to_date: expect.any(Date),
        },
        page: 1,
        limit: 20,
        sortBy: undefined,
        sortOrder: undefined,
      });
    });

    it("should limit page size to maximum 100", async () => {
      mockReq.query = { limit: "500" };
      costEstimateService.listCostEstimates.mockResolvedValue(mockCostEstimates);

      await getCostEstimates(mockReq, mockRes, mockNext);

      expect(costEstimateService.listCostEstimates).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
        })
      );
    });

    it("should use default values when query params not provided", async () => {
      mockReq.query = {};
      costEstimateService.listCostEstimates.mockResolvedValue(mockCostEstimates);

      await getCostEstimates(mockReq, mockRes, mockNext);

      expect(costEstimateService.listCostEstimates).toHaveBeenCalledWith({
        filters: {
          status: undefined,
          type: undefined,
          student_id: undefined,
          search: undefined,
          from_date: undefined,
          to_date: undefined,
        },
        page: 1,
        limit: 20,
        sortBy: undefined,
        sortOrder: undefined,
      });
    });
  });

  describe("getCostEstimateById", () => {
    const mockCostEstimate = {
      id: "ce-1",
      estimate_number: 1,
      recipient_name: "John Doe",
      status: "DRAFT",
      total_amount: 1500.0,
      items: [],
    };

    it("should get cost estimate by ID successfully", async () => {
      mockReq.params = { id: "ce-1" };
      costEstimateService.getCostEstimate.mockResolvedValue(mockCostEstimate);

      await getCostEstimateById(mockReq, mockRes, mockNext);

      expect(costEstimateService.getCostEstimate).toHaveBeenCalledWith("ce-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cost estimate retrieved successfully",
        data: mockCostEstimate,
      });
    });
  });

  describe("createNewCostEstimate", () => {
    const mockCreateData = {
      recipient_name: "John Doe",
      recipient_email: "john@example.com",
      items: [
        { description: "Driving Lessons", quantity: 10, unit_price: 50 },
      ],
    };

    const mockCreatedEstimate = {
      id: "ce-1",
      estimate_number: 1,
      ...mockCreateData,
      total_amount: 500.0,
      status: "DRAFT",
    };

    it("should create cost estimate successfully", async () => {
      mockReq.body = mockCreateData;
      costEstimateService.createCostEstimate.mockResolvedValue(mockCreatedEstimate);

      await createNewCostEstimate(mockReq, mockRes, mockNext);

      expect(costEstimateService.createCostEstimate).toHaveBeenCalledWith(
        mockCreateData,
        "account-1",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cost estimate created successfully",
        data: mockCreatedEstimate,
      });
    });

    it("should handle missing account gracefully", async () => {
      mockReq.body = mockCreateData;
      mockReq.account = undefined;
      costEstimateService.createCostEstimate.mockResolvedValue(mockCreatedEstimate);

      await createNewCostEstimate(mockReq, mockRes, mockNext);

      expect(costEstimateService.createCostEstimate).toHaveBeenCalledWith(
        mockCreateData,
        undefined,
        "en"
      );
    });
  });

  describe("updateExistingCostEstimate", () => {
    const mockUpdateData = {
      recipient_name: "Jane Doe",
      status: "SENT",
    };

    const mockUpdatedEstimate = {
      id: "ce-1",
      estimate_number: 1,
      recipient_name: "Jane Doe",
      status: "SENT",
      total_amount: 500.0,
    };

    it("should update cost estimate successfully", async () => {
      mockReq.params = { id: "ce-1" };
      mockReq.body = mockUpdateData;
      costEstimateService.updateCostEstimate.mockResolvedValue(mockUpdatedEstimate);

      await updateExistingCostEstimate(mockReq, mockRes, mockNext);

      expect(costEstimateService.updateCostEstimate).toHaveBeenCalledWith(
        "ce-1",
        mockUpdateData,
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cost estimate updated successfully",
        data: mockUpdatedEstimate,
      });
    });
  });

  describe("deleteCostEstimateById", () => {
    it("should delete cost estimate successfully", async () => {
      mockReq.params = { id: "ce-1" };
      costEstimateService.deleteCostEstimate.mockResolvedValue(undefined);

      await deleteCostEstimateById(mockReq, mockRes, mockNext);

      expect(costEstimateService.deleteCostEstimate).toHaveBeenCalledWith("ce-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Cost estimate deleted successfully",
      });
    });
  });

  describe("generatePdf", () => {
    it("should generate PDF successfully", async () => {
      mockReq.params = { id: "ce-1" };
      costEstimateService.generateCostEstimatePdf.mockResolvedValue({
        url: "https://example.com/pdf/ce-1.pdf",
        file_id: "file-1",
      });

      await generatePdf(mockReq, mockRes, mockNext);

      expect(costEstimateService.generateCostEstimatePdf).toHaveBeenCalledWith("ce-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "PDF generated successfully",
        data: {
          url: "https://example.com/pdf/ce-1.pdf",
          file_id: "file-1",
        },
      });
    });
  });

  describe("getPdf", () => {
    it("should get PDF URL successfully", async () => {
      mockReq.params = { id: "ce-1" };
      costEstimateService.getCostEstimatePdfUrl.mockResolvedValue(
        "https://example.com/pdf/ce-1.pdf"
      );

      await getPdf(mockReq, mockRes, mockNext);

      expect(costEstimateService.getCostEstimatePdfUrl).toHaveBeenCalledWith("ce-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "PDF retrieved successfully",
        data: { url: "https://example.com/pdf/ce-1.pdf" },
      });
    });
  });

  describe("sendByEmail", () => {
    const mockCostEstimate = {
      id: "ce-1",
      estimate_number: 1,
      estimate_number_formatted: "CE-001",
      recipient_name: "John Doe",
      total_amount: 1500.0,
      valid_until: new Date(),
      pdf_file_id: "file-1",
      class: { name: "Class A" },
    };

    it("should send email successfully with existing PDF", async () => {
      mockReq.params = { id: "ce-1" };
      mockReq.body = { email: "john@example.com", message: "Please review" };

      costEstimateService.getCostEstimate.mockResolvedValue(mockCostEstimate);
      costEstimateService.getCostEstimatePdfUrl.mockResolvedValue(
        "https://example.com/pdf/ce-1.pdf"
      );
      emailService.sendCostEstimateEmail.mockResolvedValue(undefined);
      costEstimateService.markCostEstimateAsSent.mockResolvedValue(undefined);

      await sendByEmail(mockReq, mockRes, mockNext);

      expect(costEstimateService.getCostEstimate).toHaveBeenCalledWith("ce-1", "en");
      expect(costEstimateService.getCostEstimatePdfUrl).toHaveBeenCalledWith("ce-1", "en");
      expect(emailService.sendCostEstimateEmail).toHaveBeenCalledWith({
        toEmail: "john@example.com",
        recipientName: "John Doe",
        estimateNumber: "CE-001",
        totalAmount: "1500",
        className: "Class A",
        validUntil: mockCostEstimate.valid_until,
        pdfUrl: "https://example.com/pdf/ce-1.pdf",
        customMessage: "Please review",
      });
      expect(costEstimateService.markCostEstimateAsSent).toHaveBeenCalledWith(
        "ce-1",
        "john@example.com",
        "en"
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    it("should generate PDF if not exists before sending email", async () => {
      const estimateWithoutPdf = { ...mockCostEstimate, pdf_file_id: null };
      mockReq.params = { id: "ce-1" };
      mockReq.body = { email: "john@example.com" };

      costEstimateService.getCostEstimate.mockResolvedValue(estimateWithoutPdf);
      costEstimateService.generateCostEstimatePdf.mockResolvedValue({
        url: "https://example.com/pdf/ce-1.pdf",
        file_id: "file-1",
      });
      emailService.sendCostEstimateEmail.mockResolvedValue(undefined);
      costEstimateService.markCostEstimateAsSent.mockResolvedValue(undefined);

      await sendByEmail(mockReq, mockRes, mockNext);

      expect(costEstimateService.generateCostEstimatePdf).toHaveBeenCalledWith("ce-1", "en");
      expect(emailService.sendCostEstimateEmail).toHaveBeenCalled();
    });

    it("should throw error when email is missing", async () => {
      mockReq.params = { id: "ce-1" };
      mockReq.body = { message: "Please review" };

      await expect(sendByEmail(mockReq, mockRes, mockNext)).rejects.toThrow();
    });
  });

  describe("getConversion", () => {
    const mockConversionData = {
      recipient_name: "John Doe",
      recipient_email: "john@example.com",
      recipient_phone: "+49123456789",
      class_id: "class-1",
    };

    it("should get conversion data successfully", async () => {
      mockReq.params = { id: "ce-1" };
      costEstimateService.getConversionData.mockResolvedValue(mockConversionData);

      await getConversion(mockReq, mockRes, mockNext);

      expect(costEstimateService.getConversionData).toHaveBeenCalledWith("ce-1", "en");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: "Conversion data retrieved successfully",
        data: mockConversionData,
      });
    });
  });
});
