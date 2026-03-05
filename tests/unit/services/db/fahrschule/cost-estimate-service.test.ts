import { jest } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  costEstimate: {
    create: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    updateMany: jest.fn() as jest.Mock<any>,
    count: jest.fn() as jest.Mock<any>,
  },
  class: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  priceList: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  student: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  companySettings: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    statusCode = 400;
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock logger
jest.unstable_mockModule("../../../../../src/utils/logger.js", () => ({
  __esModule: true,
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  createServiceMessages: (language: string) => ({
    validation: {
      notFound: (entity: string) => `${entity} not found`,
    },
    costEstimate: {
      onlyDraftCanBeEdited: () => "Only draft cost estimates can be edited",
    },
  }),

  serviceMessages: {} as any,
}));

// Mock companySettings for retention days
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  __esModule: true,
  getCostEstimateRetentionDays: jest.fn().mockResolvedValue(90),
}));

// Mock PDF generation utilities (not testing PDF generation)
jest.unstable_mockModule("../../../../../src/utils/puppeteer-browser.js", () => ({
  __esModule: true,
  getPuppeteerBrowser: jest.fn(),
}));

jest.unstable_mockModule("../../../../../src/services/db/fahrschule/files-service.js", () => ({
  __esModule: true,
  uploadFileService: jest.fn(),
}));

jest.unstable_mockModule("../../../../../src/services/files/signedUrlService.js", () => ({
  __esModule: true,
  getFileSignedUrl: jest.fn(),
}));

jest.unstable_mockModule("../../../../../src/config/env.js", () => ({
  __esModule: true,
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-key",
    AWS_SECRET_ACCESS_KEY: "test-secret",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Import error classes and service functions
const { BadRequestError, NotFoundError } = await import(
  "../../../../../src/middleware/appError.js"
);

const {
  createCostEstimate,
  getCostEstimate,
  listCostEstimates,
  updateCostEstimate,
  deleteCostEstimate,
  markCostEstimateAsSent,
  deleteExpiredCostEstimates,
  getConversionData,
} = await import("../../../../../src/services/db/fahrschule/cost-estimate-service.js");

describe("Cost Estimate Service Tests", () => {
  const mockClass = {
    id: "class-1",
    name: "B",
    category: "PKW",
    deleted_at: null,
  };

  const mockPriceList = {
    id: "pricelist-1",
    name: "Standard 2024",
    deleted_at: null,
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    telephone: "+49123456789",
    address: "Musterstr. 1",
    city: "Berlin",
    postcode: "10115",
    deleted_at: null,
  };

  const mockLineItems = [
    {
      description: "Grundgebühr",
      quantity: 1,
      unit_price: 300,
      total: 300,
      category: "FEE",
      tax_rate: 19,
    },
    {
      description: "Fahrstunden",
      quantity: 10,
      unit_price: 50,
      total: 500,
      category: "PRACTICE",
      tax_rate: 19,
    },
  ];

  const mockCostEstimate = {
    id: "ce-1",
    estimate_number: 1,
    estimate_number_formatted: "KV-2024-0001",
    type: "STUDENT",
    status: "DRAFT",
    student_id: "student-1",
    recipient_name: "Max Mustermann",
    recipient_email: "max@example.com",
    recipient_phone: "+49123456789",
    recipient_address: "Musterstr. 1",
    recipient_city: "Berlin",
    recipient_postcode: "10115",
    class_id: "class-1",
    price_list_id: "pricelist-1",
    line_items: mockLineItems,
    subtotal: new Decimal(800),
    discount_type: null,
    discount_value: null,
    discount_amount: new Decimal(0),
    tax_amount: new Decimal(152),
    total_amount: new Decimal(952),
    valid_until: new Date("2024-07-01"),
    expires_at: null,
    notes: null,
    created_at: new Date("2024-06-01"),
    updated_at: new Date("2024-06-01"),
    deleted_at: null,
    pdf_file_id: null,
    created_by: "admin-1",
    sent_at: null,
    sent_to_email: null,
    student: mockStudent,
    class: mockClass,
    price_list: mockPriceList,
    pdf_file: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createCostEstimate", () => {
    it("should create a cost estimate for a student", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(mockClass);
      mockPrisma.priceList.findFirst.mockResolvedValue(mockPriceList);
      mockPrisma.student.findFirst.mockResolvedValue(mockStudent);
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        estimate_number_formatted: "KV-2024-0001",
      });

      const input = {
        type: "STUDENT" as const,
        student_id: "student-1",
        recipient_name: "Max Mustermann",
        class_id: "class-1",
        price_list_id: "pricelist-1",
        line_items: mockLineItems,
      };

      const result = await createCostEstimate(input, "admin-1");

      expect(mockPrisma.class.findFirst).toHaveBeenCalledWith({
        where: { id: "class-1", deleted_at: null },
      });
      expect(mockPrisma.priceList.findFirst).toHaveBeenCalledWith({
        where: { id: "pricelist-1", deleted_at: null },
      });
      expect(mockPrisma.student.findFirst).toHaveBeenCalledWith({
        where: { id: "student-1", deleted_at: null },
      });
      expect(mockPrisma.costEstimate.create).toHaveBeenCalled();
      // The estimate number format includes the current year
      expect(result.estimate_number_formatted).toMatch(/^KV-\d{4}-\d{4}$/);
    });

    it("should throw NotFoundError if class not found", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(null);

      const input = {
        type: "STUDENT" as const,
        recipient_name: "Max Mustermann",
        class_id: "invalid-class",
        price_list_id: "pricelist-1",
        line_items: mockLineItems,
      };

      await expect(createCostEstimate(input)).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError if price list not found", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(mockClass);
      mockPrisma.priceList.findFirst.mockResolvedValue(null);

      const input = {
        type: "STUDENT" as const,
        recipient_name: "Max Mustermann",
        class_id: "class-1",
        price_list_id: "invalid-pricelist",
        line_items: mockLineItems,
      };

      await expect(createCostEstimate(input)).rejects.toThrow(NotFoundError);
    });

    it("should throw NotFoundError if student not found for STUDENT type", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(mockClass);
      mockPrisma.priceList.findFirst.mockResolvedValue(mockPriceList);
      mockPrisma.student.findFirst.mockResolvedValue(null);

      const input = {
        type: "STUDENT" as const,
        student_id: "invalid-student",
        recipient_name: "Max Mustermann",
        class_id: "class-1",
        price_list_id: "pricelist-1",
        line_items: mockLineItems,
      };

      await expect(createCostEstimate(input)).rejects.toThrow(NotFoundError);
    });

    it("should create a custom cost estimate without student", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(mockClass);
      mockPrisma.priceList.findFirst.mockResolvedValue(mockPriceList);
      const customEstimate = {
        ...mockCostEstimate,
        type: "CUSTOM",
        student_id: null,
        student: null,
        expires_at: new Date("2024-09-01"),
      };
      mockPrisma.costEstimate.create.mockResolvedValue(customEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(customEstimate);

      const input = {
        type: "CUSTOM" as const,
        recipient_name: "Interessent Test",
        recipient_email: "test@example.com",
        class_id: "class-1",
        price_list_id: "pricelist-1",
        line_items: mockLineItems,
      };

      const result = await createCostEstimate(input);

      expect(mockPrisma.student.findFirst).not.toHaveBeenCalled();
      expect(result.type).toBe("CUSTOM");
    });

    it("should apply percentage discount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(mockClass);
      mockPrisma.priceList.findFirst.mockResolvedValue(mockPriceList);
      mockPrisma.costEstimate.create.mockResolvedValue({
        ...mockCostEstimate,
        discount_type: "PERCENTAGE",
        discount_value: new Decimal(10),
        discount_amount: new Decimal(80), // 10% of 800
      });
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const input = {
        type: "CUSTOM" as const,
        recipient_name: "Test",
        class_id: "class-1",
        price_list_id: "pricelist-1",
        line_items: mockLineItems,
        discount_type: "PERCENTAGE" as const,
        discount_value: 10,
      };

      await createCostEstimate(input);

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_type: "PERCENTAGE",
            discount_value: 10,
          }),
        })
      );
    });
  });

  describe("getCostEstimate", () => {
    it("should return a cost estimate by ID", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);

      const result = await getCostEstimate("ce-1");

      expect(mockPrisma.costEstimate.findFirst).toHaveBeenCalledWith({
        where: { id: "ce-1", deleted_at: null },
        include: expect.any(Object),
      });
      expect(result).toEqual(mockCostEstimate);
    });

    it("should throw NotFoundError if cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(getCostEstimate("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("listCostEstimates", () => {
    it("should list cost estimates with pagination", async () => {
      const estimates = [mockCostEstimate, { ...mockCostEstimate, id: "ce-2" }];
      mockPrisma.costEstimate.findMany.mockResolvedValue(estimates);
      mockPrisma.costEstimate.count.mockResolvedValue(2);

      const result = await listCostEstimates({ page: 1, limit: 10 });

      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(10);
      expect(result.totalPages).toBe(1);
    });

    it("should filter by status", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([mockCostEstimate]);
      mockPrisma.costEstimate.count.mockResolvedValue(1);

      await listCostEstimates({ filters: { status: "DRAFT" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "DRAFT",
          }),
        })
      );
    });

    it("should filter by student_id", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([mockCostEstimate]);
      mockPrisma.costEstimate.count.mockResolvedValue(1);

      await listCostEstimates({ filters: { student_id: "student-1" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            student_id: "student-1",
          }),
        })
      );
    });

    it("should support search filter", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([mockCostEstimate]);
      mockPrisma.costEstimate.count.mockResolvedValue(1);

      await listCostEstimates({ filters: { search: "Mustermann" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { recipient_name: { contains: "Mustermann", mode: "insensitive" } },
            ]),
          }),
        })
      );
    });

    it("should support sorting", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([mockCostEstimate]);
      mockPrisma.costEstimate.count.mockResolvedValue(1);

      await listCostEstimates({ sortBy: "total_amount", sortOrder: "desc" });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { total_amount: "desc" },
        })
      );
    });
  });

  describe("updateCostEstimate", () => {
    it("should update a draft cost estimate", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        recipient_name: "Updated Name",
      });

      const result = await updateCostEstimate("ce-1", { recipient_name: "Updated Name" });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith({
        where: { id: "ce-1" },
        data: expect.objectContaining({ recipient_name: "Updated Name" }),
        include: expect.any(Object),
      });
      expect(result.recipient_name).toBe("Updated Name");
    });

    it("should throw NotFoundError if cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(updateCostEstimate("nonexistent", { recipient_name: "Test" })).rejects.toThrow(
        NotFoundError
      );
    });

    it("should throw BadRequestError if status is not DRAFT", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue({
        ...mockCostEstimate,
        status: "SENT",
      });

      await expect(updateCostEstimate("ce-1", { recipient_name: "Test" })).rejects.toThrow(
        BadRequestError
      );
    });

    it("should recalculate totals when line items are updated", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const newLineItems = [
        { description: "New Item", quantity: 1, unit_price: 100, total: 100, category: "FEE" },
      ];

      await updateCostEstimate("ce-1", { line_items: newLineItems });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            line_items: newLineItems,
            subtotal: expect.any(Number),
            total_amount: expect.any(Number),
          }),
        })
      );
    });

    it("should recalculate when discount is updated", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await updateCostEstimate("ce-1", { discount_type: "FIXED", discount_value: 50 });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_type: "FIXED",
            discount_value: 50,
          }),
        })
      );
    });
  });

  describe("deleteCostEstimate", () => {
    it("should soft delete a cost estimate", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        deleted_at: new Date(),
      });

      await deleteCostEstimate("ce-1");

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith({
        where: { id: "ce-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError if cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(deleteCostEstimate("nonexistent")).rejects.toThrow(NotFoundError);
    });
  });

  describe("markCostEstimateAsSent", () => {
    it("should update status to SENT and record email", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        status: "SENT",
        sent_at: new Date(),
        sent_to_email: "max@example.com",
      });

      const result = await markCostEstimateAsSent("ce-1", "max@example.com");

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith({
        where: { id: "ce-1" },
        data: {
          status: "SENT",
          sent_at: expect.any(Date),
          sent_to_email: "max@example.com",
        },
        include: expect.any(Object),
      });
      expect(result.status).toBe("SENT");
    });

    it("should throw NotFoundError if cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(markCostEstimateAsSent("nonexistent", "test@test.com")).rejects.toThrow(
        NotFoundError
      );
    });
  });

  describe("deleteExpiredCostEstimates", () => {
    it("should delete expired CUSTOM cost estimates", async () => {
      mockPrisma.costEstimate.updateMany
        .mockResolvedValueOnce({ count: 5 })
        .mockResolvedValueOnce({ count: 3 });

      const result = await deleteExpiredCostEstimates();

      expect(mockPrisma.costEstimate.updateMany).toHaveBeenCalledWith({
        where: {
          type: "CUSTOM",
          expires_at: {
            not: null,
            lt: expect.any(Date),
          },
          deleted_at: null,
        },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.count).toBe(5);
    });

    it("should also update status to EXPIRED for past valid_until dates", async () => {
      mockPrisma.costEstimate.updateMany
        .mockResolvedValueOnce({ count: 2 })
        .mockResolvedValueOnce({ count: 10 });

      await deleteExpiredCostEstimates();

      // Check second call updates status to EXPIRED
      expect(mockPrisma.costEstimate.updateMany).toHaveBeenNthCalledWith(2, {
        where: {
          valid_until: { lt: expect.any(Date) },
          status: { not: "EXPIRED" },
          deleted_at: null,
        },
        data: { status: "EXPIRED" },
      });
    });
  });

  describe("getConversionData", () => {
    it("should return conversion data for CUSTOM type estimate", async () => {
      const customEstimate = {
        ...mockCostEstimate,
        type: "CUSTOM",
      };
      mockPrisma.costEstimate.findFirst.mockResolvedValue(customEstimate);

      const result = await getConversionData("ce-1");

      expect(result).toEqual({
        name: mockCostEstimate.recipient_name,
        email: mockCostEstimate.recipient_email,
        phone: mockCostEstimate.recipient_phone,
        address: mockCostEstimate.recipient_address,
        city: mockCostEstimate.recipient_city,
        postcode: mockCostEstimate.recipient_postcode,
        class_id: mockCostEstimate.class_id,
        price_list_id: mockCostEstimate.price_list_id,
      });
    });

    it("should throw NotFoundError if cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(getConversionData("nonexistent")).rejects.toThrow(NotFoundError);
    });

    it("should throw BadRequestError if type is STUDENT", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);

      await expect(getConversionData("ce-1")).rejects.toThrow(BadRequestError);
    });
  });
});
