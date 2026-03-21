/**
 * Booking Pricing Service Unit Tests
 *
 * Tests lesson price calculations based on student price lists:
 * - getStudentBookingInfo - Get student booking info with restrictions
 * - calculateBookingPrice - Calculate lesson price based on price list
 * - getAvailableLessonTypes - Get available lesson types for student
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { Decimal } from "@prisma/client/runtime/library";

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
  },
  trainingHours: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  createServiceMessages: (lang: string) => ({
    validation: {
      notFound: (entity: string) => `${entity} not found`,
    },
    custom: (key: string, params?: any) => {
      if (key === "student.booking_restricted") return "Booking restricted";
      if (key === "appointment.student_documents_must_be_signed") {
        return `Documents must be signed: ${params?.documentTypes || ""}`;
      }
      if (key === "student.no_license_class_assigned") {
        return lang === "de" ? "Keine Führerscheinklasse zugewiesen" : "No license class assigned";
      }
      if (key === "booking.student_no_price_list") {
        return lang === "de" ? "Keine Preisliste zugewiesen" : "No price list assigned";
      }
      if (key === "booking.student_no_classes") {
        return lang === "de" ? "Keine Klassen zugewiesen" : "No classes assigned";
      }
      if (key === "booking.class_not_assigned_to_student") {
        return lang === "de" ? "Klasse ist nicht zugeordnet" : "Class is not assigned to student";
      }
      return key;
    },
  }),
  serviceMessages: {
    validation: {
      notFound: (entity: string) => `${entity} not found`,
    },
  },
}));

// Mock document service
const mockCanStudentBookAppointments = jest.fn();
jest.unstable_mockModule("../../../../../src/services/document-service.js", () => ({
  canStudentBookAppointments: mockCanStudentBookAppointments,
}));

// Mock document validation helper
jest.unstable_mockModule("../../../../../src/utils/document-validation-helper.js", () => ({
  translateDocumentTypes: (docs: any[], messages: any) => {
    return docs.map(d => d.document_type).join(", ");
  },
}));

// Mock the companySettings module
jest.unstable_mockModule(
  "../../../../../src/services/db/fahrschule/companySettings.js",
  () => ({
    __esModule: true,
    getSchedulingDefaults: jest.fn().mockResolvedValue({
      slotIncrementMinutes: 15,
      lessonDurationMinutes: 45,
      defaultStartTime: "08:00",
      defaultEndTime: "16:30",
      bookingRequestExpiryHours: 24,
      bookingWindowDays: 14,
      minimumNoticeHours: 0,
    }),
  })
);

// Mock AppError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  NotFoundError: class NotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
  BadRequestError: class BadRequestError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "BadRequestError";
    }
  },
}));

describe("BookingPricingService", () => {
  let bookingPricingService: any;

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    booking_restricted: false,
    restriction_reason: null,
    price_list_id: "pricelist-1",
    price_list: {
      id: "pricelist-1",
      name: "Standard Preisliste",
      items: [
        {
          id: "item-1",
          entry_type_id: "entry-1",
          class_id: "class-1",
          main_class_price: 50,
          entry_type: {
            id: "entry-1",
            name: "Normale Fahrstunde",
            name_en: "Normal Driving Lesson",
            category: "PRACTICE",
          },
          class: { id: "class-1", name: "B" },
          tax_rate: { rate: 0.19, description: "MwSt 19%" },
          deleted_at: null,
        },
        {
          id: "item-2",
          entry_type_id: "entry-2",
          class_id: "class-1",
          main_class_price: 80,
          entry_type: {
            id: "entry-2",
            name: "Autobahnfahrt",
            name_en: "Highway Driving",
            category: "SPECIAL_TRIP",
          },
          class: { id: "class-1", name: "B" },
          tax_rate: null,
          deleted_at: null,
        },
      ],
    },
    classes: [{ id: "class-1", name: "B" }],
  };

  const mockStudentNoPriceList = {
    ...mockStudent,
    price_list_id: null,
    price_list: null,
  };

  const mockStudentNoClasses = {
    ...mockStudent,
    classes: [],
  };

  beforeAll(async () => {
    bookingPricingService = await import(
      "../../../../../src/services/db/fahrschule/bookingPricing.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanStudentBookAppointments.mockResolvedValue({
      canBook: true,
      missingDocuments: [],
    });
  });

  describe("getStudentBookingInfo", () => {
    it("should return booking info for eligible student", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1");

      expect(result.student_id).toBe("student-1");
      expect(result.student_name).toBe("Max Mustermann");
      expect(result.can_book).toBe(true);
      expect(result.documents_signed).toBe(true);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        bookingPricingService.getStudentBookingInfo("non-existent")
      ).rejects.toThrow(/not found/i);
    });

    it("should return cannot book when student is restricted", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        booking_restricted: true,
        restriction_reason: "Outstanding payment",
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1");

      expect(result.can_book).toBe(false);
      expect(result.cannot_book_reason).toBe("Outstanding payment");
    });

    it("should return cannot book when documents not signed", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });
      mockCanStudentBookAppointments.mockResolvedValue({
        canBook: false,
        missingDocuments: [{ document_type: "Vertrag" }],
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1");

      expect(result.can_book).toBe(false);
      expect(result.documents_signed).toBe(false);
      expect(result.missing_documents).toEqual(["Vertrag"]);
    });

    it("should return cannot book when no classes assigned", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudentNoClasses,
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1");

      expect(result.can_book).toBe(false);
      expect(result.cannot_book_reason).toContain("Keine Führerscheinklasse");
    });

    it("should return English message when language is en", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudentNoClasses,
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1", "en");

      expect(result.cannot_book_reason).toContain("No license class assigned");
    });

    it("should include price list info when available", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1");

      expect(result.price_list).toEqual({
        id: "pricelist-1",
        name: "Standard Preisliste",
      });
    });

    it("should include available classes", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: { id: "pricelist-1", name: "Standard Preisliste" },
      });

      const result = await bookingPricingService.getStudentBookingInfo("student-1");

      expect(result.available_classes).toEqual([{ id: "class-1", name: "B" }]);
    });
  });

  describe("calculateBookingPrice", () => {
    it("should calculate price using product_id", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue({ mins_per_hour: 45 });

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 90,
      });

      expect(result.unit_price).toBe(50);
      expect(result.total_price).toBe(100); // 2 units * 50
      expect(result.training_units).toBe(2);
      expect(result.mins_per_unit).toBe(45);
    });

    it("should throw BadRequestError when neither product_id nor lesson_type provided", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "student-1",
          duration_minutes: 45,
        })
      ).rejects.toThrow(/product_id.*lesson_type/i);
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "non-existent",
          product_id: "entry-1",
          duration_minutes: 45,
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError when no price list assigned", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudentNoPriceList);

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "student-1",
          product_id: "entry-1",
          duration_minutes: 45,
        })
      ).rejects.toThrow(/Preisliste/i);
    });

    it("should throw BadRequestError when no classes assigned", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        classes: [],
      });

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "student-1",
          product_id: "entry-1",
          duration_minutes: 45,
        })
      ).rejects.toThrow(/Klassen/i);
    });

    it("should throw BadRequestError when specified class not assigned", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "student-1",
          product_id: "entry-1",
          duration_minutes: 45,
          class_id: "class-99",
        })
      ).rejects.toThrow(/Klasse.*nicht zugeordnet/i);
    });

    it("should throw NotFoundError when product_id not found in price list", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "student-1",
          product_id: "non-existent",
          duration_minutes: 45,
        })
      ).rejects.toThrow(/Produkt-ID/i);
    });

    it("should use lesson_type fallback (deprecated)", async () => {
      // Mock console.warn to verify deprecation warning
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue({ mins_per_hour: 45 });

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        lesson_type: "NORMAL",
        duration_minutes: 45,
      });

      expect(result.unit_price).toBe(50);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("DEPRECATED"));
      warnSpy.mockRestore();
    });

    it("should match HIGHWAY lesson type", async () => {
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue({ mins_per_hour: 45 });

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        lesson_type: "HIGHWAY",
        duration_minutes: 45,
      });

      expect(result.unit_price).toBe(80);
      warnSpy.mockRestore();
    });

    it("should use default 45 minutes per unit when not configured", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 90,
      });

      expect(result.mins_per_unit).toBe(45);
      expect(result.training_units).toBe(2);
    });

    it("should include tax rate info when available", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 45,
      });

      expect(result.tax_rate).toEqual({
        rate: 0.19,
        description: "MwSt 19%",
      });
    });

    it("should not include tax rate when not available", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-2", // This item has no tax_rate
        duration_minutes: 45,
      });

      expect(result.tax_rate).toBeUndefined();
    });

    it("should include cancellation policy", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 45,
      });

      expect(result.cancellation_policy).toEqual({
        free_cancellation_hours: 24,
        late_cancellation_fee_percentage: 50,
      });
    });

    it("should use first class when class_id not specified", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 45,
      });

      expect(result.class.id).toBe("class-1");
      expect(result.class.name).toBe("B");
    });

    it("should include lesson type info in result", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 45,
      });

      expect(result.lesson_type).toEqual({
        id: "entry-1",
        name: "Normale Fahrstunde",
        category: "PRACTICE",
      });
    });

    it("should include price list info in result", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.trainingHours.findFirst.mockResolvedValue(null);

      const result = await bookingPricingService.calculateBookingPrice({
        student_id: "student-1",
        product_id: "entry-1",
        duration_minutes: 45,
      });

      expect(result.price_list).toEqual({
        id: "pricelist-1",
        name: "Standard Preisliste",
      });
    });

    it("should throw NotFoundError for unmatched lesson_type", async () => {
      const studentWithNoMatchingEntries = {
        ...mockStudent,
        price_list: {
          ...mockStudent.price_list,
          items: [
            {
              ...mockStudent.price_list.items[0],
              entry_type: {
                id: "entry-1",
                name: "Theorie",
                category: "THEORY",
              },
            },
          ],
        },
      };

      mockPrisma.student.findUnique.mockResolvedValue(studentWithNoMatchingEntries);

      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      await expect(
        bookingPricingService.calculateBookingPrice({
          student_id: "student-1",
          lesson_type: "EXAM",
          duration_minutes: 45,
        })
      ).rejects.toThrow(/Kein Preis/i);

      warnSpy.mockRestore();
    });
  });

  describe("getAvailableLessonTypes", () => {
    // Mock trainingHours data matching the price list entries by name patterns
    const mockTrainingHoursData = [
      { type: "PRACTICAL", product_id: null },       // matches "Fahrstunde" in "Normale Fahrstunde"
      { type: "SPECIAL_HIGHWAY", product_id: null },  // matches "Autobahnfahrt"
    ];

    it("should return available lesson types for student", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: {
          ...mockStudent.price_list,
          items: mockStudent.price_list.items.map(item => ({
            ...item,
            status: "ACTIVE",
          })),
        },
      });
      mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingHoursData);

      const result = await bookingPricingService.getAvailableLessonTypes("student-1");

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("entry-1");
      expect(result[0].name).toBe("Normale Fahrstunde");
      expect(result[0].price_per_unit).toBe(50);
      expect(result[0].training_type).toBe("PRACTICAL");
    });

    it("should throw NotFoundError when student not found", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(null);

      await expect(
        bookingPricingService.getAvailableLessonTypes("non-existent")
      ).rejects.toThrow(/not found/i);
    });

    it("should return empty array when no price list", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudentNoPriceList);

      const result = await bookingPricingService.getAvailableLessonTypes("student-1");

      expect(result).toEqual([]);
    });

    it("should return empty array when no classes assigned", async () => {
      mockPrisma.student.findUnique.mockResolvedValue(mockStudentNoClasses);

      const result = await bookingPricingService.getAvailableLessonTypes("student-1");

      expect(result).toEqual([]);
    });

    it("should filter by class_id when provided", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: {
          ...mockStudent.price_list,
          items: mockStudent.price_list.items.map(item => ({
            ...item,
            status: "ACTIVE",
          })),
        },
      });
      mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingHoursData);

      const result = await bookingPricingService.getAvailableLessonTypes("student-1", "class-1");

      expect(result).toHaveLength(2);
    });

    it("should return English names when language is en", async () => {
      mockPrisma.student.findUnique.mockResolvedValue({
        ...mockStudent,
        price_list: {
          ...mockStudent.price_list,
          items: mockStudent.price_list.items.map(item => ({
            ...item,
            status: "ACTIVE",
          })),
        },
      });
      mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingHoursData);

      const result = await bookingPricingService.getAvailableLessonTypes(
        "student-1",
        undefined,
        "en"
      );

      expect(result[0].name).toBe("Normal Driving Lesson");
      expect(result[0].name_de).toBe("Normale Fahrstunde");
    });

    it("should remove duplicate lesson types", async () => {
      const studentWithDuplicates = {
        ...mockStudent,
        price_list: {
          ...mockStudent.price_list,
          items: [
            ...mockStudent.price_list.items.map(item => ({
              ...item,
              status: "ACTIVE",
            })),
            {
              ...mockStudent.price_list.items[0],
              id: "item-3",
              status: "ACTIVE",
            },
          ],
        },
      };

      mockPrisma.student.findUnique.mockResolvedValue(studentWithDuplicates);
      mockPrisma.trainingHours.findMany.mockResolvedValue(mockTrainingHoursData);

      const result = await bookingPricingService.getAvailableLessonTypes("student-1");

      // Should have 2 unique entries (deduplicated by training type)
      expect(result).toHaveLength(2);
    });

    it("should only include bookable categories", async () => {
      const studentWithMixedCategories = {
        ...mockStudent,
        price_list: {
          ...mockStudent.price_list,
          items: [
            {
              ...mockStudent.price_list.items[0],
              status: "ACTIVE",
            },
            {
              id: "item-fee",
              entry_type_id: "entry-fee",
              class_id: "class-1",
              main_class_price: 100,
              entry_type: {
                id: "entry-fee",
                name: "Gebühr",
                category: "FEE", // Not bookable — no training type will match this
              },
              class: { id: "class-1", name: "B" },
              status: "ACTIVE",
              deleted_at: null,
            },
          ],
        },
      };

      mockPrisma.student.findUnique.mockResolvedValue(studentWithMixedCategories);
      // Only return PRACTICAL — no training type maps to "Gebühr"
      mockPrisma.trainingHours.findMany.mockResolvedValue([
        { type: "PRACTICAL", product_id: null },
      ]);

      const result = await bookingPricingService.getAvailableLessonTypes("student-1");

      expect(result).toHaveLength(1);
      expect(result[0].category).toBe("PRACTICE");
    });
  });
});
