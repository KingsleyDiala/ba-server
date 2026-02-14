/**
 * Data Export Service Tests (F2)
 *
 * Tests GDPR data export functionality:
 * - canRequestExport: Rate limiting (1 per 24h)
 * - generateDataExport: Correct structure for student/instructor
 * - requestDataExport: Email sending with JSON attachment
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  account: {
    findUnique: jest.fn(),
  },
  student: {
    findUnique: jest.fn(),
  },
  drivingInstructor: {
    findUnique: jest.fn(),
  },
  lesson: {
    findMany: jest.fn(),
  },
  trainingInvoice: {
    findMany: jest.fn(),
  },
  paymentRecord: {
    findMany: jest.fn(),
  },
  bookingRequest: {
    findMany: jest.fn(),
  },
  auditLog: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock email service
const mockSendEmail = jest.fn();
const mockGetEmailCompanyData = jest.fn();

jest.unstable_mockModule("../../../../../src/templates/email/email-service.js", () => ({
  __esModule: true,
  sendEmail: mockSendEmail,
  getEmailCompanyData: mockGetEmailCompanyData,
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

// Mock date-fns (pass through)
jest.unstable_mockModule("date-fns", () => ({
  __esModule: true,
  format: jest.fn(() => "2024-06-15"),
}));

jest.unstable_mockModule("date-fns/locale", () => ({
  __esModule: true,
  de: {},
}));

describe("Data Export Service (F2)", () => {
  let canRequestExport: typeof import("../../../../../src/services/db/auth/data-export-service.js").canRequestExport;
  let generateDataExport: typeof import("../../../../../src/services/db/auth/data-export-service.js").generateDataExport;
  let requestDataExport: typeof import("../../../../../src/services/db/auth/data-export-service.js").requestDataExport;

  const mockStudentAccount = {
    id: "account-1",
    email: "student@test.de",
    entity_type: "STUDENT",
    entity_id: "student-1",
    is_active: true,
    email_verified: true,
    email_verified_at: new Date("2024-01-01"),
    two_factor_enabled: false,
    two_factor_method: null,
    last_login_at: new Date("2024-06-01"),
    created_at: new Date("2023-06-01"),
    updated_at: new Date("2024-06-01"),
  };

  const mockInstructorAccount = {
    id: "account-2",
    email: "instructor@test.de",
    entity_type: "INSTRUCTOR",
    entity_id: "instructor-1",
    is_active: true,
    email_verified: true,
    email_verified_at: new Date("2024-01-01"),
    two_factor_enabled: true,
    two_factor_method: "TOTP",
    last_login_at: new Date("2024-06-01"),
    created_at: new Date("2023-01-01"),
    updated_at: new Date("2024-06-01"),
  };

  const mockStudent = {
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    middle_name: null,
    email: "max@test.de",
    telephone: "+49123456",
    address: "Musterstraße 1",
    city: "Berlin",
    postcode: "10115",
    birthday: new Date("2000-01-15"),
    gender: "MALE",
    salutation: "Herr",
    balance: 500,
    paid: 2000,
    created_at: new Date("2023-06-01"),
    registered_at: new Date("2023-06-01"),
    updated_at: new Date("2024-01-01"),
  };

  const mockInstructor = {
    id: "instructor-1",
    first_name: "Anna",
    last_name: "Lehrerin",
    middle_name: null,
    email: "anna@test.de",
    telephone: "+49654321",
    address: "Lehrerweg 5",
    city: "München",
    postcode: "80331",
    birthday: new Date("1985-03-20"),
    gender: "FEMALE",
    salutation: "Frau",
    training_classes: ["B", "BE"],
    active_since: new Date("2015-01-01"),
    status: "ACTIVE",
    created_at: new Date("2023-01-01"),
    updated_at: new Date("2024-01-01"),
  };

  beforeAll(async () => {
    const service = await import("../../../../../src/services/db/auth/data-export-service.js");
    canRequestExport = service.canRequestExport;
    generateDataExport = service.generateDataExport;
    requestDataExport = service.requestDataExport;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ===========================================================================
  // canRequestExport - Rate Limiting
  // ===========================================================================
  describe("canRequestExport", () => {
    it("should allow export when no recent export exists", async () => {
      mockPrisma.auditLog.findFirst.mockResolvedValue(null);

      const result = await canRequestExport("account-1");

      expect(result.allowed).toBe(true);
      expect(result.nextAvailableAt).toBeNull();
    });

    it("should deny export when one was requested within 24 hours", async () => {
      const recentExport = {
        created_at: new Date(Date.now() - 12 * 60 * 60 * 1000), // 12 hours ago
      };
      mockPrisma.auditLog.findFirst.mockResolvedValue(recentExport);

      const result = await canRequestExport("account-1");

      expect(result.allowed).toBe(false);
      expect(result.nextAvailableAt).not.toBeNull();
    });

    it("should return correct nextAvailableAt time", async () => {
      const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
      mockPrisma.auditLog.findFirst.mockResolvedValue({ created_at: twelveHoursAgo });

      const result = await canRequestExport("account-1");

      expect(result.allowed).toBe(false);
      // nextAvailableAt should be 24h after the recent export (i.e., ~12h from now)
      const nextAvailable = new Date(result.nextAvailableAt!);
      const expectedTime = new Date(twelveHoursAgo.getTime() + 24 * 60 * 60 * 1000);
      expect(nextAvailable.getTime()).toBe(expectedTime.getTime());
    });

    it("should query for DATA_EXPORT_REQUESTED audit logs within 24h", async () => {
      mockPrisma.auditLog.findFirst.mockResolvedValue(null);

      await canRequestExport("account-1");

      expect(mockPrisma.auditLog.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            account_id: "account-1",
            action: "DATA_EXPORT_REQUESTED",
            created_at: expect.objectContaining({ gte: expect.any(Date) }),
          }),
        })
      );
    });
  });

  // ===========================================================================
  // generateDataExport - Student
  // ===========================================================================
  describe("generateDataExport - Student", () => {
    it("should generate complete export for student account", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockStudentAccount);
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.lesson.findMany.mockResolvedValue([{ id: "lesson-1", status: "COMPLETED" }]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([{ id: "inv-1", total_amount: 500 }]);
      mockPrisma.paymentRecord.findMany.mockResolvedValue([{ id: "pay-1", total_amount: 500 }]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([{ id: "booking-1", status: "CONFIRMED" }]);
      mockPrisma.auditLog.findMany.mockResolvedValue([{ action: "LOGIN", created_at: new Date() }]);

      const result = await generateDataExport("account-1");

      expect(result.exportType).toBe("GDPR_DATA_EXPORT");
      expect(result.account).toBeDefined();
      expect((result.account as any).email).toBe("student@test.de");
      expect(result.student).toBeDefined();
      expect((result.student as any).personalInfo).toEqual(mockStudent);
      expect((result.student as any).lessons).toHaveLength(1);
      expect((result.student as any).invoices).toHaveLength(1);
      expect((result.student as any).payments).toHaveLength(1);
      expect((result.student as any).bookingRequests).toHaveLength(1);
      expect(result.auditLogs).toBeDefined();
    });

    it("should throw error when account not found", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(null);

      await expect(generateDataExport("non-existent")).rejects.toThrow("Account not found");
    });

    it("should handle student with no lessons/invoices", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockStudentAccount);
      mockPrisma.student.findUnique.mockResolvedValue(mockStudent);
      mockPrisma.lesson.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);

      const result = await generateDataExport("account-1");

      expect((result.student as any).lessons).toEqual([]);
      expect((result.student as any).invoices).toEqual([]);
    });

    it("should handle non-existent student entity gracefully", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockStudentAccount);
      mockPrisma.student.findUnique.mockResolvedValue(null);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);

      const result = await generateDataExport("account-1");

      expect(result.student).toEqual({});
    });
  });

  // ===========================================================================
  // generateDataExport - Instructor
  // ===========================================================================
  describe("generateDataExport - Instructor", () => {
    it("should generate complete export for instructor account", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockInstructorAccount);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(mockInstructor);
      mockPrisma.lesson.findMany.mockResolvedValue([{ id: "lesson-1" }]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([{ id: "booking-1" }]);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);

      const result = await generateDataExport("account-2");

      expect(result.instructor).toBeDefined();
      expect((result.instructor as any).personalInfo).toEqual(mockInstructor);
      expect((result.instructor as any).lessons).toHaveLength(1);
      expect((result.instructor as any).bookingRequests).toHaveLength(1);
      expect(result.student).toBeUndefined();
    });

    it("should handle non-existent instructor entity gracefully", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(mockInstructorAccount);
      mockPrisma.drivingInstructor.findUnique.mockResolvedValue(null);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);

      const result = await generateDataExport("account-2");

      expect(result.instructor).toEqual({});
    });
  });

  // ===========================================================================
  // requestDataExport - Email Sending
  // ===========================================================================
  describe("requestDataExport", () => {
    it("should send email with JSON attachment for student", async () => {
      // generateDataExport calls
      mockPrisma.account.findUnique
        .mockResolvedValueOnce(mockStudentAccount) // first call in generateDataExport
        .mockResolvedValueOnce(mockStudentAccount); // second call in requestDataExport
      mockPrisma.student.findUnique
        .mockResolvedValueOnce(mockStudent) // in exportStudentData
        .mockResolvedValueOnce(mockStudent); // in requestDataExport (user name lookup)
      mockPrisma.lesson.findMany.mockResolvedValue([]);
      mockPrisma.trainingInvoice.findMany.mockResolvedValue([]);
      mockPrisma.paymentRecord.findMany.mockResolvedValue([]);
      mockPrisma.bookingRequest.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockGetEmailCompanyData.mockResolvedValue({ companyName: "Fahrschule Test" });
      mockSendEmail.mockResolvedValue(undefined);

      await requestDataExport("account-1");

      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "student@test.de",
          subject: expect.stringContaining("Datenexport"),
          html: expect.any(String),
          text: expect.any(String),
          attachments: expect.arrayContaining([
            expect.objectContaining({
              filename: expect.stringContaining("datenexport-"),
              content: expect.any(Buffer),
            }),
          ]),
        })
      );
    });

    it("should throw error when account not found during export", async () => {
      mockPrisma.account.findUnique.mockResolvedValue(null);

      await expect(requestDataExport("non-existent")).rejects.toThrow("Account not found");
    });
  });
});
