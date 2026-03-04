import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock benefactor config service
jest.unstable_mockModule(
  "../../../src/services/db/fahrschule/studentBenefactorConfigService.js",
  () => ({
    __esModule: true,
    getStudentBenefactorConfigsService: jest.fn(),
    getStudentBenefactorConfigService: jest.fn(),
    createStudentBenefactorConfigService: jest.fn(),
    updateStudentBenefactorConfigService: jest.fn(),
    deleteStudentBenefactorConfigService: jest.fn(),
    calculateBenefactorCoverage: jest.fn(),
  })
);

// Mock translation helpers
jest.unstable_mockModule("../../../src/utils/response-translation-helper.js", () => ({
  __esModule: true,
  getLanguageFromReq: jest.fn(() => "en"),
  createResponseMessages: jest.fn(() => ({})),
}));

jest.unstable_mockModule("../../../src/utils/translate.js", () => ({
  __esModule: true,
  translateSuccess: jest.fn(
    (key: string, _lang: string, params?: Record<string, any>) =>
      `Success: ${key} ${params ? JSON.stringify(params) : ""}`
  ),
  translateError: jest.fn((key: string) => `Error: ${key}`),
}));

// Import mocked services
const benefactorService = (await import(
  "../../../src/services/db/fahrschule/studentBenefactorConfigService.js"
)) as any;

// Import controller functions dynamically after all mocks
const {
  getStudentBenefactorConfigsController,
  getStudentBenefactorConfigController,
  createStudentBenefactorConfigController,
  updateStudentBenefactorConfigController,
  deleteStudentBenefactorConfigController,
  calculateBenefactorCoverageController,
} = await import("../../../src/controllers/fahrschule/benefactor-config-controller.js");

describe("Benefactor Config Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  const mockBenefactorConfig = {
    id: "config-1",
    student_id: "student-1",
    benefactor_id: "benefactor-1",
    coverage_percent: new Decimal(100),
    max_amount: new Decimal(5000),
    categories: ["THEORY", "PRACTICAL"],
    current_amount_used: new Decimal(500),
    is_active: true,
    start_date: new Date("2024-01-01"),
    end_date: new Date("2024-12-31"),
    student: { id: "student-1", first_name: "John", last_name: "Doe" },
    benefactor: { id: "benefactor-1", name: "City Youth Program" },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
      getLanguage: jest.fn().mockReturnValue("en"),
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getStudentBenefactorConfigsController", () => {
    it("should return all benefactor configs for a student", async () => {
      mockReq.params = { studentId: "student-1" };
      const mockConfigs = [mockBenefactorConfig];
      benefactorService.getStudentBenefactorConfigsService.mockResolvedValue(mockConfigs);

      await getStudentBenefactorConfigsController(mockReq, mockRes, mockNext);

      expect(benefactorService.getStudentBenefactorConfigsService).toHaveBeenCalledWith(
        "student-1"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockConfigs,
      });
    });

    it("should call next on error", async () => {
      mockReq.params = { studentId: "student-1" };
      const error = new Error("Database error");
      benefactorService.getStudentBenefactorConfigsService.mockRejectedValue(error);

      await getStudentBenefactorConfigsController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe("getStudentBenefactorConfigController", () => {
    it("should return single benefactor config by ID", async () => {
      mockReq.params = { id: "config-1" };
      benefactorService.getStudentBenefactorConfigService.mockResolvedValue(mockBenefactorConfig);

      await getStudentBenefactorConfigController(mockReq, mockRes, mockNext);

      expect(benefactorService.getStudentBenefactorConfigService).toHaveBeenCalledWith("config-1");
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockBenefactorConfig,
      });
    });
  });

  describe("createStudentBenefactorConfigController", () => {
    it("should create benefactor config successfully", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.body = {
        benefactor_id: "benefactor-1",
        coverage_percent: 100,
        max_amount: 5000,
        categories: ["THEORY"],
        start_date: "2024-01-01",
      };

      benefactorService.createStudentBenefactorConfigService.mockResolvedValue(
        mockBenefactorConfig
      );

      await createStudentBenefactorConfigController(mockReq, mockRes, mockNext);

      expect(benefactorService.createStudentBenefactorConfigService).toHaveBeenCalledWith({
        student_id: "student-1",
        benefactor_id: "benefactor-1",
        coverage_percent: 100,
        max_amount: 5000,
        categories: ["THEORY"],
        start_date: "2024-01-01",
      });
      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("benefactor.config_created"),
        data: mockBenefactorConfig,
      });
    });
  });

  describe("updateStudentBenefactorConfigController", () => {
    it("should update benefactor config successfully", async () => {
      mockReq.params = { id: "config-1" };
      mockReq.body = {
        coverage_percent: 80,
        is_active: false,
      };

      const updatedConfig = {
        ...mockBenefactorConfig,
        coverage_percent: new Decimal(80),
        is_active: false,
      };
      benefactorService.updateStudentBenefactorConfigService.mockResolvedValue(updatedConfig);

      await updateStudentBenefactorConfigController(mockReq, mockRes, mockNext);

      expect(benefactorService.updateStudentBenefactorConfigService).toHaveBeenCalledWith(
        "config-1",
        mockReq.body
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("benefactor.config_updated"),
        data: updatedConfig,
      });
    });
  });

  describe("deleteStudentBenefactorConfigController", () => {
    it("should delete benefactor config successfully", async () => {
      mockReq.params = { id: "config-1" };
      benefactorService.deleteStudentBenefactorConfigService.mockResolvedValue(true);

      await deleteStudentBenefactorConfigController(mockReq, mockRes, mockNext);

      expect(benefactorService.deleteStudentBenefactorConfigService).toHaveBeenCalledWith(
        "config-1"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        message: expect.stringContaining("benefactor.config_deleted"),
      });
    });
  });

  describe("calculateBenefactorCoverageController", () => {
    it("should calculate coverage for a student", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.body = {
        line_item: {
          line_total: 100,
          category: "THEORY",
        },
      };

      const mockCoverage = [
        {
          benefactorId: "benefactor-1",
          benefactorName: "City Youth Program",
          amount: new Decimal(100),
          coveragePercent: new Decimal(100),
          remainingLimit: new Decimal(4500),
        },
      ];
      benefactorService.calculateBenefactorCoverage.mockResolvedValue(mockCoverage);

      await calculateBenefactorCoverageController(mockReq, mockRes, mockNext);

      expect(benefactorService.calculateBenefactorCoverage).toHaveBeenCalledWith(
        "student-1",
        new Decimal(100),
        "THEORY"
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: mockCoverage,
      });
    });

    it("should calculate when no benefactor coverage", async () => {
      mockReq.params = { studentId: "student-1" };
      mockReq.body = { line_item: { line_total: 100, category: undefined } };

      benefactorService.calculateBenefactorCoverage.mockResolvedValue([]);

      await calculateBenefactorCoverageController(mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith({
        success: true,
        data: [],
      });
    });
  });
});
