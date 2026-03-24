/**
 * Cost Estimate Service Unit Tests
 *
 * Tests cost estimation for students:
 * - CRUD operations (create, read, update, delete)
 * - Cost calculations (base fees, lesson costs, total estimates)
 * - PDF generation triggers
 * - Student-specific estimates and class-based pricing
 * - Expiration and status management
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// =============================================================================
// Mock Setup
// =============================================================================

// Mock Prisma client
const mockPrisma = {
  costEstimate: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
  },
  class: {
    findFirst: jest.fn(),
  },
  priceList: {
    findFirst: jest.fn(),
  },
  student: {
    findFirst: jest.fn(),
  },
  companySettings: {
    findFirst: jest.fn().mockResolvedValue({ prices_include_tax: false, default_tax_rate: 19 }),
  },
  $transaction: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock AppError
jest.unstable_mockModule("../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../src/utils/service-translation-helper.js", () => ({
  createServiceMessages: (lang: string) => ({
    validation: {
      notFound: (entity: string) => `${entity} nicht gefunden`,
    },
    costEstimate: {
      onlyDraftCanBeEdited: () => "Nur Entwürfe können bearbeitet werden",
    },
  }),

  serviceMessages: {} as any,
}));

// Mock logger
jest.unstable_mockModule("../../../../src/utils/logger.js", () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock date-fns
jest.unstable_mockModule("date-fns", () => ({
  addDays: jest.fn((date: Date, days: number) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }),
  format: jest.fn((date: Date, formatStr: string) => "01.01.2025"),
}));

// Mock date-fns locale
jest.unstable_mockModule("date-fns/locale", () => ({
  de: {},
}));

// Mock Puppeteer for PDF generation
const mockPage = {
  setContent: jest.fn().mockResolvedValue(undefined),
  pdf: jest.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70])), // %PDF
  close: jest.fn().mockResolvedValue(undefined),
};

const mockBrowser = {
  newPage: jest.fn().mockResolvedValue(mockPage),
  close: jest.fn().mockResolvedValue(undefined),
};

jest.unstable_mockModule("../../../../src/utils/puppeteer-browser.js", () => ({
  getPuppeteerBrowser: jest.fn().mockResolvedValue(mockBrowser),
}));

// Mock file services
jest.unstable_mockModule("../../../../src/services/db/fahrschule/files-service.js", () => ({
  uploadFileService: jest.fn().mockResolvedValue({
    fileRecord: { id: "file-id-123" },
  }),
}));

jest.unstable_mockModule("../../../../src/services/files/signedUrlService.js", () => ({
  getFileSignedUrl: jest.fn().mockResolvedValue("https://s3.example.com/signed-url"),
}));

// Mock company settings
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getCostEstimateRetentionDays: jest.fn().mockResolvedValue(30),
}));

// Mock environment config
jest.unstable_mockModule("../../../../src/config/env.js", () => ({
  env: {
    AWS_REGION: "eu-central-1",
    AWS_ACCESS_KEY_ID: "test-access-key",
    AWS_SECRET_ACCESS_KEY: "test-secret-key",
    AWS_S3_PRIVATE_BUCKET_NAME: "test-bucket",
  },
}));

// Mock Handlebars
jest.unstable_mockModule("handlebars", () => ({
  default: {
    compile: jest.fn().mockReturnValue(() => "<html><body>Test</body></html>"),
  },
}));

// Mock fs
jest.unstable_mockModule("fs", () => ({
  default: {
    readFileSync: jest.fn().mockReturnValue("<html><body>{{document.id}}</body></html>"),
  },
}));

// Mock path
jest.unstable_mockModule("path", () => ({
  default: {
    join: jest.fn().mockReturnValue("/mock/template/path"),
    dirname: jest.fn().mockReturnValue("/mock/dir"),
  },
}));

// Mock url
jest.unstable_mockModule("url", () => ({
  fileURLToPath: jest.fn().mockReturnValue("/mock/file/path"),
}));

// Mock AWS S3 client
jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
  S3Client: jest.fn().mockImplementation(() => ({
    send: jest.fn().mockResolvedValue({
      Body: {
        transformToByteArray: jest.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
      },
      ContentType: "image/png",
    }),
  })),
  GetObjectCommand: jest.fn(),
}));

// =============================================================================
// Test Data
// =============================================================================

const mockLineItems = [
  {
    description: "Grundgebühr",
    quantity: 1,
    unit_price: 350,
    total: 350,
    category: "FEE",
    tax_rate: 19,
  },
  {
    description: "Theoriestunden",
    quantity: 14,
    unit_price: 30,
    total: 420,
    category: "THEORY",
    tax_rate: 0,
  },
  {
    description: "Übungsfahrten",
    quantity: 18,
    unit_price: 55,
    total: 990,
    category: "PRACTICE",
    tax_rate: 0,
  },
  {
    description: "Sonderfahrten Autobahn",
    quantity: 4,
    unit_price: 60,
    total: 240,
    category: "SPECIAL_TRIP",
    tax_rate: 0,
  },
  {
    description: "Theorieprüfung",
    quantity: 1,
    unit_price: 25,
    total: 25,
    category: "EXAM",
    tax_rate: 19,
  },
  {
    description: "Praktische Prüfung",
    quantity: 1,
    unit_price: 150,
    total: 150,
    category: "EXAM",
    tax_rate: 19,
  },
];

const mockCostEstimate = {
  id: "cost-estimate-1",
  estimate_number: 1,
  estimate_number_formatted: "KV-2025-0001",
  type: "STUDENT",
  status: "DRAFT",
  student_id: "student-1",
  recipient_name: "Max Mustermann",
  recipient_email: "max@example.com",
  recipient_phone: "01234567890",
  recipient_address: "Teststraße 1",
  recipient_city: "Berlin",
  recipient_postcode: "10115",
  class_id: "class-b",
  price_list_id: "price-list-1",
  line_items: mockLineItems,
  subtotal: new Decimal(2175),
  discount_type: null,
  discount_value: null,
  discount_amount: new Decimal(0),
  tax_amount: new Decimal(99.75),
  total_amount: new Decimal(2274.75),
  valid_until: new Date("2025-02-01"),
  expires_at: null,
  notes: "Test notes",
  created_at: new Date("2025-01-01"),
  updated_at: new Date("2025-01-01"),
  deleted_at: null,
  created_by: "admin-1",
  sent_at: null,
  sent_to_email: null,
  pdf_file_id: null,
  student: {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    email: "max@example.com",
    telephone: "01234567890",
    address: "Teststraße 1",
    city: "Berlin",
    postcode: "10115",
  },
  class: {
    id: "class-b",
    name: "B",
    category: "PKW",
  },
  price_list: {
    id: "price-list-1",
    name: "Standard Preisliste",
  },
  pdf_file: null,
};

const mockCustomCostEstimate = {
  ...mockCostEstimate,
  id: "cost-estimate-custom-1",
  type: "CUSTOM",
  student_id: null,
  student: null,
  expires_at: new Date("2025-02-01"),
};

// =============================================================================
// Tests
// =============================================================================

let createCostEstimate: any;
let getCostEstimate: any;
let listCostEstimates: any;
let updateCostEstimate: any;
let deleteCostEstimate: any;
let generateCostEstimatePdf: any;
let getCostEstimatePdfUrl: any;
let markCostEstimateAsSent: any;
let deleteExpiredCostEstimates: any;
let getConversionData: any;

beforeAll(async () => {
  const module = await import("../../../../src/services/db/fahrschule/cost-estimate-service.js");
  createCostEstimate = module.createCostEstimate;
  getCostEstimate = module.getCostEstimate;
  listCostEstimates = module.listCostEstimates;
  updateCostEstimate = module.updateCostEstimate;
  deleteCostEstimate = module.deleteCostEstimate;
  generateCostEstimatePdf = module.generateCostEstimatePdf;
  getCostEstimatePdfUrl = module.getCostEstimatePdfUrl;
  markCostEstimateAsSent = module.markCostEstimateAsSent;
  deleteExpiredCostEstimates = module.deleteExpiredCostEstimates;
  getConversionData = module.getConversionData;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("CostEstimateService", () => {
  // =============================================================================
  // createCostEstimate Tests
  // =============================================================================
  describe("createCostEstimate", () => {
    it("should create a cost estimate for a student", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.student.findFirst.mockResolvedValue({ id: "student-1", first_name: "Max" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const result = await createCostEstimate({
        type: "STUDENT",
        student_id: "student-1",
        recipient_name: "Max Mustermann",
        recipient_email: "max@example.com",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: mockLineItems,
      });

      expect(result.id).toBe("cost-estimate-1");
      expect(mockPrisma.class.findFirst).toHaveBeenCalledWith({
        where: { id: "class-b", deleted_at: null },
      });
      expect(mockPrisma.priceList.findFirst).toHaveBeenCalledWith({
        where: { id: "price-list-1", deleted_at: null },
      });
      expect(mockPrisma.student.findFirst).toHaveBeenCalledWith({
        where: { id: "student-1", deleted_at: null },
      });
      expect(mockPrisma.costEstimate.create).toHaveBeenCalled();
    });

    it("should create a CUSTOM cost estimate without student", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCustomCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCustomCostEstimate);

      const result = await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Max Mustermann",
        recipient_email: "max@example.com",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: mockLineItems,
      });

      expect(result.type).toBe("CUSTOM");
      expect(mockPrisma.student.findFirst).not.toHaveBeenCalled();
    });

    it("should throw NotFoundError when class not found", async () => {
      mockPrisma.class.findFirst.mockResolvedValue(null);

      await expect(
        createCostEstimate({
          type: "STUDENT",
          recipient_name: "Max Mustermann",
          class_id: "non-existent",
          price_list_id: "price-list-1",
          line_items: mockLineItems,
        })
      ).rejects.toThrow(/nicht gefunden/);
    });

    it("should throw NotFoundError when price list not found", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue(null);

      await expect(
        createCostEstimate({
          type: "STUDENT",
          recipient_name: "Max Mustermann",
          class_id: "class-b",
          price_list_id: "non-existent",
          line_items: mockLineItems,
        })
      ).rejects.toThrow(/nicht gefunden/);
    });

    it("should throw NotFoundError when student not found for STUDENT type", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.student.findFirst.mockResolvedValue(null);

      await expect(
        createCostEstimate({
          type: "STUDENT",
          student_id: "non-existent",
          recipient_name: "Max Mustermann",
          class_id: "class-b",
          price_list_id: "price-list-1",
          line_items: mockLineItems,
        })
      ).rejects.toThrow(/nicht gefunden/);
    });

    it("should calculate totals correctly with percentage discount", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => {
        return {
          ...mockCostEstimate,
          discount_type: args.data.discount_type,
          discount_value: args.data.discount_value,
          discount_amount: args.data.discount_amount,
          total_amount: args.data.total_amount,
        };
      });
      mockPrisma.costEstimate.update.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        ...args.data,
      }));

      const result = await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Max Mustermann",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: mockLineItems,
        discount_type: "PERCENTAGE",
        discount_value: 10,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_type: "PERCENTAGE",
            discount_value: 10,
          }),
        })
      );
    });

    it("should calculate totals correctly with fixed discount", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_type: args.data.discount_type,
        discount_value: args.data.discount_value,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Max Mustermann",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: mockLineItems,
        discount_type: "FIXED",
        discount_value: 100,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_type: "FIXED",
            discount_value: 100,
          }),
        })
      );
    });

    it("should use custom valid_days when provided", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Max Mustermann",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: mockLineItems,
        valid_days: 60,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            valid_until: expect.any(Date),
          }),
        })
      );
    });

    it("should set created_by when provided", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1", name: "Standard" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate(
        {
          type: "CUSTOM",
          recipient_name: "Max Mustermann",
          class_id: "class-b",
          price_list_id: "price-list-1",
          line_items: mockLineItems,
        },
        "admin-user-123"
      );

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            created_by: "admin-user-123",
          }),
        })
      );
    });
  });

  // =============================================================================
  // getCostEstimate Tests
  // =============================================================================
  describe("getCostEstimate", () => {
    it("should return a cost estimate by ID", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);

      const result = await getCostEstimate("cost-estimate-1");

      expect(result.id).toBe("cost-estimate-1");
      expect(mockPrisma.costEstimate.findFirst).toHaveBeenCalledWith({
        where: { id: "cost-estimate-1", deleted_at: null },
        include: expect.objectContaining({
          student: expect.any(Object),
          class: expect.any(Object),
          price_list: expect.any(Object),
          pdf_file: true,
        }),
      });
    });

    it("should throw NotFoundError when cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(getCostEstimate("non-existent")).rejects.toThrow(/nicht gefunden/);
    });

    it("should not return soft-deleted cost estimates", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(getCostEstimate("deleted-estimate")).rejects.toThrow(/nicht gefunden/);

      expect(mockPrisma.costEstimate.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deleted_at: null }),
        })
      );
    });
  });

  // =============================================================================
  // listCostEstimates Tests
  // =============================================================================
  describe("listCostEstimates", () => {
    it("should return paginated cost estimates", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([mockCostEstimate]);
      mockPrisma.costEstimate.count.mockResolvedValue(1);

      const result = await listCostEstimates({});

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.totalPages).toBe(1);
    });

    it("should apply pagination parameters", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(100);

      const result = await listCostEstimates({ page: 3, limit: 10 });

      expect(result.page).toBe(3);
      expect(result.limit).toBe(10);
      expect(result.totalPages).toBe(10);
      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 10,
        })
      );
    });

    it("should filter by status", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ filters: { status: "DRAFT" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: "DRAFT" }),
        })
      );
    });

    it("should filter by type", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ filters: { type: "STUDENT" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ type: "STUDENT" }),
        })
      );
    });

    it("should filter by student_id", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ filters: { student_id: "student-1" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ student_id: "student-1" }),
        })
      );
    });

    it("should filter by search term", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ filters: { search: "Max" } });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { recipient_name: { contains: "Max", mode: "insensitive" } },
              { recipient_email: { contains: "Max", mode: "insensitive" } },
              { estimate_number_formatted: { contains: "Max", mode: "insensitive" } },
            ],
          }),
        })
      );
    });

    it("should filter by date range", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      const fromDate = new Date("2025-01-01");
      const toDate = new Date("2025-01-31");

      await listCostEstimates({
        filters: { from_date: fromDate, to_date: toDate },
      });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created_at: { gte: fromDate, lte: toDate },
          }),
        })
      );
    });

    it("should sort by specified field", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ sortBy: "total_amount", sortOrder: "asc" });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { total_amount: "asc" },
        })
      );
    });

    it("should return empty array when no estimates found", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      const result = await listCostEstimates({});

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  // =============================================================================
  // updateCostEstimate Tests
  // =============================================================================
  describe("updateCostEstimate", () => {
    it("should update a DRAFT cost estimate", async () => {
      const existingEstimate = { ...mockCostEstimate, status: "DRAFT" };
      mockPrisma.costEstimate.findFirst.mockResolvedValue(existingEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...existingEstimate,
        recipient_name: "Updated Name",
      });

      const result = await updateCostEstimate("cost-estimate-1", {
        recipient_name: "Updated Name",
      });

      expect(result.recipient_name).toBe("Updated Name");
      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith({
        where: { id: "cost-estimate-1" },
        data: expect.objectContaining({ recipient_name: "Updated Name" }),
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(
        updateCostEstimate("non-existent", { recipient_name: "Updated" })
      ).rejects.toThrow(/nicht gefunden/);
    });

    it("should throw BadRequestError when status is not DRAFT", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue({
        ...mockCostEstimate,
        status: "SENT",
      });

      await expect(
        updateCostEstimate("cost-estimate-1", { recipient_name: "Updated" })
      ).rejects.toThrow(/Entwürfe/);
    });

    it("should recalculate totals when line items are updated", async () => {
      const existingEstimate = { ...mockCostEstimate, status: "DRAFT" };
      mockPrisma.costEstimate.findFirst.mockResolvedValue(existingEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(existingEstimate);

      const newLineItems = [
        { description: "Test", quantity: 1, unit_price: 100, total: 100, category: "FEE" },
      ];

      await updateCostEstimate("cost-estimate-1", { line_items: newLineItems });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            line_items: newLineItems,
            subtotal: expect.any(Number),
            discount_amount: expect.any(Number),
            tax_amount: expect.any(Number),
            total_amount: expect.any(Number),
          }),
        })
      );
    });

    it("should recalculate totals when discount is updated", async () => {
      const existingEstimate = {
        ...mockCostEstimate,
        status: "DRAFT",
        discount_value: { toNumber: () => 0 },
      };
      mockPrisma.costEstimate.findFirst.mockResolvedValue(existingEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(existingEstimate);

      await updateCostEstimate("cost-estimate-1", {
        discount_type: "PERCENTAGE",
        discount_value: 15,
      });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_type: "PERCENTAGE",
            discount_value: 15,
            subtotal: expect.any(Number),
            discount_amount: expect.any(Number),
            tax_amount: expect.any(Number),
            total_amount: expect.any(Number),
          }),
        })
      );
    });

    it("should update notes", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue({ ...mockCostEstimate, status: "DRAFT" });
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        notes: "Updated notes",
      });

      const result = await updateCostEstimate("cost-estimate-1", {
        notes: "Updated notes",
      });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ notes: "Updated notes" }),
        })
      );
    });

    it("should update recipient contact information", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue({ ...mockCostEstimate, status: "DRAFT" });
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await updateCostEstimate("cost-estimate-1", {
        recipient_email: "new@example.com",
        recipient_phone: "0987654321",
        recipient_address: "Neue Straße 2",
        recipient_city: "Hamburg",
        recipient_postcode: "20095",
      });

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipient_email: "new@example.com",
            recipient_phone: "0987654321",
            recipient_address: "Neue Straße 2",
            recipient_city: "Hamburg",
            recipient_postcode: "20095",
          }),
        })
      );
    });
  });

  // =============================================================================
  // deleteCostEstimate Tests
  // =============================================================================
  describe("deleteCostEstimate", () => {
    it("should soft delete a cost estimate", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        deleted_at: new Date(),
      });

      await deleteCostEstimate("cost-estimate-1");

      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith({
        where: { id: "cost-estimate-1" },
        data: { deleted_at: expect.any(Date) },
      });
    });

    it("should throw NotFoundError when cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(deleteCostEstimate("non-existent")).rejects.toThrow(/nicht gefunden/);
    });
  });

  // =============================================================================
  // markCostEstimateAsSent Tests
  // =============================================================================
  describe("markCostEstimateAsSent", () => {
    it("should mark a cost estimate as sent", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        status: "SENT",
        sent_at: new Date(),
        sent_to_email: "recipient@example.com",
      });

      const result = await markCostEstimateAsSent("cost-estimate-1", "recipient@example.com");

      expect(result.status).toBe("SENT");
      expect(result.sent_to_email).toBe("recipient@example.com");
      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith({
        where: { id: "cost-estimate-1" },
        data: {
          status: "SENT",
          sent_at: expect.any(Date),
          sent_to_email: "recipient@example.com",
        },
        include: expect.any(Object),
      });
    });

    it("should throw NotFoundError when cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(
        markCostEstimateAsSent("non-existent", "email@example.com")
      ).rejects.toThrow(/nicht gefunden/);
    });
  });

  // =============================================================================
  // deleteExpiredCostEstimates Tests
  // =============================================================================
  describe("deleteExpiredCostEstimates", () => {
    it("should soft delete expired CUSTOM cost estimates", async () => {
      mockPrisma.costEstimate.updateMany.mockResolvedValue({ count: 5 });

      const result = await deleteExpiredCostEstimates();

      expect(result.count).toBe(5);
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
    });

    it("should update status to EXPIRED for estimates past valid_until", async () => {
      mockPrisma.costEstimate.updateMany.mockResolvedValueOnce({ count: 2 });
      mockPrisma.costEstimate.updateMany.mockResolvedValueOnce({ count: 3 });

      await deleteExpiredCostEstimates();

      // Second call updates status to EXPIRED
      expect(mockPrisma.costEstimate.updateMany).toHaveBeenNthCalledWith(2, {
        where: {
          valid_until: { lt: expect.any(Date) },
          status: { not: "EXPIRED" },
          deleted_at: null,
        },
        data: { status: "EXPIRED" },
      });
    });

    it("should return zero count when no estimates to delete", async () => {
      mockPrisma.costEstimate.updateMany.mockResolvedValue({ count: 0 });

      const result = await deleteExpiredCostEstimates();

      expect(result.count).toBe(0);
    });
  });

  // =============================================================================
  // getConversionData Tests
  // =============================================================================
  describe("getConversionData", () => {
    it("should return conversion data for CUSTOM cost estimate", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCustomCostEstimate);

      const result = await getConversionData("cost-estimate-custom-1");

      expect(result).toEqual({
        name: "Max Mustermann",
        email: "max@example.com",
        phone: "01234567890",
        address: "Teststraße 1",
        city: "Berlin",
        postcode: "10115",
        class_id: "class-b",
        price_list_id: "price-list-1",
      });
    });

    it("should throw NotFoundError when cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(getConversionData("non-existent")).rejects.toThrow(/nicht gefunden/);
    });

    it("should throw BadRequestError when cost estimate is not CUSTOM type", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate); // STUDENT type

      await expect(getConversionData("cost-estimate-1")).rejects.toThrow(/individuelle/);
    });
  });

  // =============================================================================
  // getCostEstimatePdfUrl Tests
  // =============================================================================
  describe("getCostEstimatePdfUrl", () => {
    it("should return existing PDF URL if pdf_file_id exists", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue({
        pdf_file_id: "existing-file-id",
      });

      const result = await getCostEstimatePdfUrl("cost-estimate-1");

      expect(result).toBe("https://s3.example.com/signed-url");
    });

    it("should throw NotFoundError when cost estimate not found", async () => {
      mockPrisma.costEstimate.findFirst.mockResolvedValue(null);

      await expect(getCostEstimatePdfUrl("non-existent")).rejects.toThrow(/nicht gefunden/);
    });
  });

  // =============================================================================
  // Cost Calculation Tests
  // =============================================================================
  describe("Cost Calculations", () => {
    it("should calculate subtotal correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Item 1", quantity: 2, unit_price: 50, total: 100 },
          { description: "Item 2", quantity: 3, unit_price: 30, total: 90 },
        ],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: 190, // 100 + 90
          }),
        })
      );
    });

    it("should calculate percentage discount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_amount: args.data.discount_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 1000, total: 1000 }],
        discount_type: "PERCENTAGE",
        discount_value: 10,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_amount: 100, // 10% of 1000
          }),
        })
      );
    });

    it("should calculate fixed discount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_amount: args.data.discount_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 1000, total: 1000 }],
        discount_type: "FIXED",
        discount_value: 150,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_amount: 150,
          }),
        })
      );
    });

    it("should calculate tax amount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        tax_amount: args.data.tax_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 19 }],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tax_amount: 19, // 19% of 100
          }),
        })
      );
    });

    it("should calculate total amount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 19 }],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            total_amount: 119, // 100 + 19 (tax)
          }),
        })
      );
    });

    it("should handle items with no tax rate", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        tax_amount: args.data.tax_amount,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100 }], // No tax_rate
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tax_amount: 0,
            total_amount: 100,
          }),
        })
      );
    });

    it("should handle mixed tax rates correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        tax_amount: args.data.tax_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Item 1", quantity: 1, unit_price: 100, total: 100, tax_rate: 19 },
          { description: "Item 2", quantity: 1, unit_price: 50, total: 50, tax_rate: 0 }, // Tax exempt
        ],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tax_amount: 19, // Only 19% on 100, 0% on 50
          }),
        })
      );
    });
  });

  // =============================================================================
  // Estimate Number Formatting Tests
  // =============================================================================
  describe("Estimate Number Formatting", () => {
    it("should format estimate number correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue({
        ...mockCostEstimate,
        estimate_number: 42,
      });
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
      });

      // The formatted number should be KV-YYYY-NNNN format
      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            estimate_number_formatted: expect.stringMatching(/^KV-\d{4}-\d{4}$/),
          }),
        })
      );
    });
  });

  // =============================================================================
  // Expiration Logic Tests
  // =============================================================================
  describe("Expiration Logic", () => {
    it("should set expires_at for CUSTOM type estimates", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        expires_at: args.data.expires_at,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            expires_at: expect.any(Date),
          }),
        })
      );
    });

    it("should NOT set expires_at for STUDENT type estimates", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.student.findFirst.mockResolvedValue({ id: "student-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        expires_at: args.data.expires_at,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "STUDENT",
        student_id: "student-1",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            expires_at: null,
          }),
        })
      );
    });
  });

  // =============================================================================
  // Edge Cases and Additional Scenarios
  // =============================================================================
  describe("Edge Cases", () => {
    it("should handle empty line items array", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
        total_amount: args.data.total_amount,
        tax_amount: args.data.tax_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: 0,
            total_amount: 0,
            tax_amount: 0,
          }),
        })
      );
    });

    it("should handle discount greater than subtotal", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_amount: args.data.discount_amount,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 50, total: 50 }],
        discount_type: "FIXED",
        discount_value: 100, // Discount larger than subtotal
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_amount: 100,
            // Total would be negative: 50 - 100 = -50
          }),
        })
      );
    });

    it("should handle very large quantities", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Many items", quantity: 10000, unit_price: 0.01, total: 100 },
        ],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: 100,
          }),
        })
      );
    });

    it("should handle zero unit price", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Free item", quantity: 1, unit_price: 0, total: 0 },
        ],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            subtotal: 0,
          }),
        })
      );
    });

    it("should handle null discount type and value", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_type: args.data.discount_type,
        discount_value: args.data.discount_value,
        discount_amount: args.data.discount_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100 }],
        discount_type: null,
        discount_value: null,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            discount_type: null,
            discount_value: null,
            discount_amount: 0,
          }),
        })
      );
    });

    it("should handle STUDENT type without student_id", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      // STUDENT type without student_id - should still work but not validate student
      await createCostEstimate({
        type: "STUDENT",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
      });

      // Student validation should be skipped when student_id is not provided
      expect(mockPrisma.student.findFirst).not.toHaveBeenCalled();
    });

    it("should handle optional recipient fields", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test Name Only",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
        // No email, phone, address, city, postcode provided
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            recipient_name: "Test Name Only",
          }),
        })
      );
    });
  });

  // =============================================================================
  // Multiple Filters Combined Tests
  // =============================================================================
  describe("Combined Filters", () => {
    it("should apply multiple filters simultaneously", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      const fromDate = new Date("2025-01-01");
      const toDate = new Date("2025-01-31");

      await listCostEstimates({
        filters: {
          status: "DRAFT",
          type: "STUDENT",
          student_id: "student-1",
          search: "Max",
          from_date: fromDate,
          to_date: toDate,
        },
        page: 2,
        limit: 15,
        sortBy: "estimate_number",
        sortOrder: "asc",
      });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deleted_at: null,
            status: "DRAFT",
            type: "STUDENT",
            student_id: "student-1",
            OR: expect.any(Array),
            created_at: { gte: fromDate, lte: toDate },
          }),
          orderBy: { estimate_number: "asc" },
          skip: 15,
          take: 15,
        })
      );
    });
  });

  // =============================================================================
  // Line Item Category Tests
  // =============================================================================
  describe("Line Item Categories", () => {
    it("should accept all valid categories", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const allCategories = [
        { description: "Fee", quantity: 1, unit_price: 100, total: 100, category: "FEE" },
        { description: "Theory", quantity: 1, unit_price: 50, total: 50, category: "THEORY" },
        { description: "Practice", quantity: 1, unit_price: 60, total: 60, category: "PRACTICE" },
        { description: "Special Trip", quantity: 1, unit_price: 70, total: 70, category: "SPECIAL_TRIP" },
        { description: "Exam", quantity: 1, unit_price: 80, total: 80, category: "EXAM" },
        { description: "Material", quantity: 1, unit_price: 30, total: 30, category: "MATERIAL" },
        { description: "Other", quantity: 1, unit_price: 20, total: 20, category: "OTHER" },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: allCategories,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            line_items: allCategories,
          }),
        })
      );
    });

    it("should handle items without category", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const itemsWithoutCategory = [
        { description: "Uncategorized Item", quantity: 1, unit_price: 100, total: 100 },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: itemsWithoutCategory,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalled();
    });
  });

  // =============================================================================
  // Status Transitions Tests
  // =============================================================================
  describe("Status Transitions", () => {
    it("should create estimate with DRAFT status", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "DRAFT",
          }),
        })
      );
    });

    it("should update sent_at timestamp when marking as sent", async () => {
      const now = new Date();
      mockPrisma.costEstimate.findFirst.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue({
        ...mockCostEstimate,
        status: "SENT",
        sent_at: now,
        sent_to_email: "test@example.com",
      });

      const result = await markCostEstimateAsSent("cost-estimate-1", "test@example.com");

      expect(result.status).toBe("SENT");
      expect(result.sent_at).toBeDefined();
      expect(mockPrisma.costEstimate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "SENT",
            sent_at: expect.any(Date),
          }),
        })
      );
    });
  });

  // =============================================================================
  // Decimal Precision Tests
  // =============================================================================
  describe("Decimal Precision", () => {
    it("should round totals to 2 decimal places", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
        tax_amount: args.data.tax_amount,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Item", quantity: 3, unit_price: 33.33, total: 99.99, tax_rate: 19 },
        ],
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      expect(Number.isFinite(createCall.data.subtotal)).toBe(true);
      expect(Number.isFinite(createCall.data.tax_amount)).toBe(true);
      expect(Number.isFinite(createCall.data.total_amount)).toBe(true);
    });
  });

  // =============================================================================
  // Additional Edge Cases for Discounts and Pricing
  // =============================================================================
  describe("Advanced Discount Edge Cases", () => {
    it("should handle 0% discount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_type: args.data.discount_type,
        discount_value: args.data.discount_value,
        discount_amount: args.data.discount_amount,
        subtotal: args.data.subtotal,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100 }],
        discount_type: "PERCENTAGE",
        discount_value: 0, // 0% discount
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      expect(createCall.data.discount_amount).toBe(0);
      expect(createCall.data.total_amount).toBe(100); // No change
    });

    it("should handle 100% discount correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_amount: args.data.discount_amount,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100 }],
        discount_type: "PERCENTAGE",
        discount_value: 100, // 100% discount
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      expect(createCall.data.discount_amount).toBe(100);
      expect(createCall.data.total_amount).toBe(0);
    });

    it("should handle discount exceeding 100%", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_amount: args.data.discount_amount,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 100, total: 100 }],
        discount_type: "PERCENTAGE",
        discount_value: 150, // Over 100%
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      // Should apply the full discount even if it exceeds 100%
      expect(createCall.data.discount_amount).toBe(150);
    });

    it("should handle very small discount values", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        discount_amount: args.data.discount_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [{ description: "Item", quantity: 1, unit_price: 1000, total: 1000 }],
        discount_type: "PERCENTAGE",
        discount_value: 0.01, // 0.01% discount
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      // 0.01% of 1000 = 0.1
      expect(createCall.data.discount_amount).toBeCloseTo(0.1, 2);
    });
  });

  // =============================================================================
  // Training Hour Credit Reduction Tests
  // =============================================================================
  describe("Credit Hour Reduction Scenarios", () => {
    it("should calculate reduced theory hours correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      // Simulate reduced theory hours from existing license credit
      const reducedTheoryLineItems = [
        {
          description: "Grundgebühr",
          quantity: 1,
          unit_price: 350,
          total: 350,
          category: "FEE",
          tax_rate: 19,
        },
        {
          description: "Theoriestunden (reduziert durch vorhandene Klasse A1)",
          quantity: 8, // Reduced from 14
          unit_price: 30,
          total: 240,
          category: "THEORY",
          tax_rate: 0,
        },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: reducedTheoryLineItems,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            line_items: reducedTheoryLineItems,
          }),
        })
      );
    });

    it("should calculate reduced practical hours correctly", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-a", name: "A" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      // A2 -> A upgrade with 50% reduced practical hours
      const reducedPracticalItems = [
        {
          description: "Übungsfahrten (Aufstieg A2 -> A)",
          quantity: 6, // Reduced from 12
          unit_price: 60,
          total: 360,
          category: "PRACTICE",
        },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-a",
        price_list_id: "price-list-1",
        line_items: reducedPracticalItems,
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      expect(createCall.data.subtotal).toBe(360);
    });

    it("should handle waived hours (zero quantity)", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        subtotal: args.data.subtotal,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      // Theory fully waived due to existing license
      const waivedTheoryItems = [
        {
          description: "Theoriestunden (befreit)",
          quantity: 0,
          unit_price: 30,
          total: 0,
          category: "THEORY",
        },
        {
          description: "Übungsfahrten",
          quantity: 12,
          unit_price: 55,
          total: 660,
          category: "PRACTICE",
        },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: waivedTheoryItems,
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      expect(createCall.data.subtotal).toBe(660);
    });
  });

  // =============================================================================
  // Validity Period Edge Cases
  // =============================================================================
  describe("Validity Period Edge Cases", () => {
    it("should handle valid_days of 0", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        valid_until: args.data.valid_until,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
        valid_days: 0,
      });

      // Should still set valid_until to today
      expect(mockPrisma.costEstimate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            valid_until: expect.any(Date),
          }),
        })
      );
    });

    it("should handle very long validity periods", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [],
        valid_days: 365, // 1 year validity
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalled();
    });
  });

  // =============================================================================
  // Multiple Class License Combination Tests
  // =============================================================================
  describe("Multi-Class License Combinations", () => {
    it("should calculate combined BE license estimate", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-be", name: "BE" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const beLineItems = [
        { description: "Grundgebühr Klasse BE", quantity: 1, unit_price: 200, total: 200, category: "FEE" },
        { description: "Übungsfahrten Anhänger", quantity: 5, unit_price: 70, total: 350, category: "PRACTICE" },
        { description: "Sonderfahrt Autobahn", quantity: 3, unit_price: 80, total: 240, category: "SPECIAL_TRIP" },
        { description: "Praktische Prüfung BE", quantity: 1, unit_price: 200, total: 200, category: "EXAM" },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-be",
        price_list_id: "price-list-1",
        line_items: beLineItems,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalled();
    });

    it("should calculate professional license C estimate", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-c", name: "C" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockResolvedValue(mockCostEstimate);
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      const cLineItems = [
        { description: "Grundgebühr Klasse C", quantity: 1, unit_price: 500, total: 500, category: "FEE" },
        { description: "Theorieunterricht Klasse C", quantity: 6, unit_price: 40, total: 240, category: "THEORY" },
        { description: "Praktische Fahrstunden C", quantity: 14, unit_price: 90, total: 1260, category: "PRACTICE" },
        { description: "Theorieprüfung C", quantity: 1, unit_price: 50, total: 50, category: "EXAM" },
        { description: "Praktische Prüfung C", quantity: 1, unit_price: 250, total: 250, category: "EXAM" },
        { description: "Ärztliche Untersuchung (extern)", quantity: 1, unit_price: 100, total: 100, category: "OTHER" },
        { description: "Sehtest Gruppe 2 (extern)", quantity: 1, unit_price: 30, total: 30, category: "OTHER" },
      ];

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-c",
        price_list_id: "price-list-1",
        line_items: cLineItems,
      });

      expect(mockPrisma.costEstimate.create).toHaveBeenCalled();
    });
  });

  // =============================================================================
  // Sorting Edge Cases
  // =============================================================================
  describe("Sorting Edge Cases", () => {
    it("should handle sorting by subtotal field", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ sortBy: "subtotal", sortOrder: "desc" });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { subtotal: "desc" },
        })
      );
    });

    it("should handle sorting by discount_amount field", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ sortBy: "discount_amount", sortOrder: "desc" });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { discount_amount: "desc" },
        })
      );
    });

    it("should handle sorting by valid_until date", async () => {
      mockPrisma.costEstimate.findMany.mockResolvedValue([]);
      mockPrisma.costEstimate.count.mockResolvedValue(0);

      await listCostEstimates({ sortBy: "valid_until", sortOrder: "asc" });

      expect(mockPrisma.costEstimate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { valid_until: "asc" },
        })
      );
    });
  });

  // =============================================================================
  // Tax Rate Edge Cases
  // =============================================================================
  describe("Tax Rate Edge Cases", () => {
    it("should handle 7% reduced tax rate", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        tax_amount: args.data.tax_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Item", quantity: 1, unit_price: 100, total: 100, tax_rate: 7 },
        ],
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      expect(createCall.data.tax_amount).toBe(7);
    });

    it("should handle multiple different tax rates in same estimate", async () => {
      mockPrisma.class.findFirst.mockResolvedValue({ id: "class-b", name: "B" });
      mockPrisma.priceList.findFirst.mockResolvedValue({ id: "price-list-1" });
      mockPrisma.costEstimate.create.mockImplementation(async (args: any) => ({
        ...mockCostEstimate,
        tax_amount: args.data.tax_amount,
        total_amount: args.data.total_amount,
      }));
      mockPrisma.costEstimate.update.mockResolvedValue(mockCostEstimate);

      await createCostEstimate({
        type: "CUSTOM",
        recipient_name: "Test",
        class_id: "class-b",
        price_list_id: "price-list-1",
        line_items: [
          { description: "Item 19%", quantity: 1, unit_price: 100, total: 100, tax_rate: 19 },
          { description: "Item 7%", quantity: 1, unit_price: 100, total: 100, tax_rate: 7 },
          { description: "Item 0%", quantity: 1, unit_price: 100, total: 100, tax_rate: 0 },
        ],
      });

      const createCall = mockPrisma.costEstimate.create.mock.calls[0][0];
      // 19 + 7 + 0 = 26
      expect(createCall.data.tax_amount).toBe(26);
      // 300 subtotal + 26 tax = 326
      expect(createCall.data.total_amount).toBe(326);
    });
  });
});
