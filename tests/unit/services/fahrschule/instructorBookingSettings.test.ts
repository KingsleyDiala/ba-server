/**
 * Instructor Booking Settings Service Unit Tests
 *
 * Tests for instructor booking settings operations:
 * - Get or create settings
 * - Get settings (nullable)
 * - Update settings (upsert)
 * - Delete settings (soft delete)
 * - Get all settings
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockFindFirst = jest.fn();
const mockFindUnique = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockUpsert = jest.fn();
const mockFindMany = jest.fn();

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: {
    instructorBookingSettings: {
      findFirst: mockFindFirst,
      findUnique: mockFindUnique,
      create: mockCreate,
      update: mockUpdate,
      upsert: mockUpsert,
      findMany: mockFindMany,
    },
  },
}));

// Mock companySettings (getSchedulingDefaults is called by getOrCreateSettings)
jest.unstable_mockModule("../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    defaultLessonDurationMinutes: 90,
    bufferMinutesBetweenLessons: 0,
    bookingRequestExpiryHours: 24,
    bookingWindowDays: 14,
    minimumNoticeHours: 0,
  }),
}));

describe("Instructor Booking Settings Service Tests", () => {
  let getOrCreateSettings: typeof import("../../../../src/services/db/fahrschule/instructorBookingSettings.js").getOrCreateSettings;
  let getSettings: typeof import("../../../../src/services/db/fahrschule/instructorBookingSettings.js").getSettings;
  let updateSettings: typeof import("../../../../src/services/db/fahrschule/instructorBookingSettings.js").updateSettings;
  let deleteSettings: typeof import("../../../../src/services/db/fahrschule/instructorBookingSettings.js").deleteSettings;
  let getAllSettings: typeof import("../../../../src/services/db/fahrschule/instructorBookingSettings.js").getAllSettings;

  const mockSettings = {
    id: "settings-123",
    instructor_id: "instructor-123",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 0,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const mockSettingsWithInstructor = {
    ...mockSettings,
    instructor: {
      id: "instructor-123",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
    },
  };

  beforeAll(async () => {
    const module = await import("../../../../src/services/db/fahrschule/instructorBookingSettings.js");
    getOrCreateSettings = module.getOrCreateSettings;
    getSettings = module.getSettings;
    updateSettings = module.updateSettings;
    deleteSettings = module.deleteSettings;
    getAllSettings = module.getAllSettings;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getOrCreateSettings", () => {
    it("should return existing settings if found", async () => {
      mockFindFirst.mockResolvedValue(mockSettings);

      const result = await getOrCreateSettings("instructor-123");

      expect(mockFindFirst).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-123", deleted_at: null },
      });
      expect(mockCreate).not.toHaveBeenCalled();
      expect(result).toEqual(mockSettings);
    });

    it("should create new settings with defaults if not found", async () => {
      mockFindFirst.mockResolvedValue(null);
      mockCreate.mockResolvedValue(mockSettings);

      const result = await getOrCreateSettings("instructor-123");

      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          instructor_id: "instructor-123",
          auto_approve: false,
          request_expiry_hours: 24,
          booking_window_days: 14,
          min_notice_hours: 0,
        },
      });
      expect(result).toEqual(mockSettings);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        instructorBookingSettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
          create: jest.fn(),
        },
      };

      const result = await getOrCreateSettings("instructor-123", mockTx as any);

      expect(mockTx.instructorBookingSettings.findFirst).toHaveBeenCalled();
      expect(mockFindFirst).not.toHaveBeenCalled();
      expect(result).toEqual(mockSettings);
    });
  });

  describe("getSettings", () => {
    it("should return settings if found", async () => {
      mockFindUnique.mockResolvedValue(mockSettings);

      const result = await getSettings("instructor-123");

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-123", deleted_at: null },
      });
      expect(result).toEqual(mockSettings);
    });

    it("should return null if settings not found", async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await getSettings("instructor-123");

      expect(result).toBeNull();
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        instructorBookingSettings: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      };

      const result = await getSettings("instructor-123", mockTx as any);

      expect(mockTx.instructorBookingSettings.findUnique).toHaveBeenCalled();
      expect(result).toBeNull();
    });
  });

  describe("updateSettings", () => {
    const updateData = {
      auto_approve: true,
      request_expiry_hours: 48,
      booking_window_days: 21,
      min_notice_hours: 2,
    };

    it("should upsert settings with provided data", async () => {
      mockUpsert.mockResolvedValue({
        ...mockSettings,
        ...updateData,
      });

      const result = await updateSettings("instructor-123", updateData);

      expect(mockUpsert).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-123" },
        update: {
          ...updateData,
          updated_at: expect.any(Date),
        },
        create: {
          instructor_id: "instructor-123",
          auto_approve: true,
          request_expiry_hours: 48,
          booking_window_days: 21,
          min_notice_hours: 2,
        },
      });
      expect(result.auto_approve).toBe(true);
      expect(result.request_expiry_hours).toBe(48);
    });

    it("should use default values when creating new settings", async () => {
      mockUpsert.mockResolvedValue({
        ...mockSettings,
        auto_approve: true,
      });

      await updateSettings("instructor-123", { auto_approve: true });

      expect(mockUpsert).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-123" },
        update: expect.objectContaining({
          auto_approve: true,
        }),
        create: expect.objectContaining({
          instructor_id: "instructor-123",
          auto_approve: true,
          request_expiry_hours: 24,
          booking_window_days: 14,
          min_notice_hours: 0,
        }),
      });
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        instructorBookingSettings: {
          upsert: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      await updateSettings("instructor-123", updateData, mockTx as any);

      expect(mockTx.instructorBookingSettings.upsert).toHaveBeenCalled();
      expect(mockUpsert).not.toHaveBeenCalled();
    });
  });

  describe("deleteSettings", () => {
    it("should soft delete existing settings", async () => {
      mockFindUnique.mockResolvedValue(mockSettings);
      mockUpdate.mockResolvedValue({
        ...mockSettings,
        deleted_at: new Date(),
      });

      const result = await deleteSettings("instructor-123");

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-123" },
      });
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-123" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result?.deleted_at).not.toBeNull();
    });

    it("should return null if settings do not exist", async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await deleteSettings("instructor-123");

      expect(mockUpdate).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        instructorBookingSettings: {
          findUnique: jest.fn().mockResolvedValue(mockSettings),
          update: jest.fn().mockResolvedValue({ ...mockSettings, deleted_at: new Date() }),
        },
      };

      await deleteSettings("instructor-123", mockTx as any);

      expect(mockTx.instructorBookingSettings.findUnique).toHaveBeenCalled();
      expect(mockTx.instructorBookingSettings.update).toHaveBeenCalled();
    });
  });

  describe("getAllSettings", () => {
    const mockAllSettings = [
      mockSettingsWithInstructor,
      {
        ...mockSettingsWithInstructor,
        id: "settings-456",
        instructor_id: "instructor-456",
        instructor: {
          id: "instructor-456",
          first_name: "Jane",
          last_name: "Smith",
          email: "jane@example.com",
        },
      },
    ];

    it("should return all active settings with instructors", async () => {
      mockFindMany.mockResolvedValue(mockAllSettings);

      const result = await getAllSettings();

      expect(mockFindMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: {
          instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
            },
          },
        },
      });
      expect(result).toHaveLength(2);
      expect(result[0].instructor.first_name).toBe("John");
      expect(result[1].instructor.first_name).toBe("Jane");
    });

    it("should return empty array when no settings exist", async () => {
      mockFindMany.mockResolvedValue([]);

      const result = await getAllSettings();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const mockTx = {
        instructorBookingSettings: {
          findMany: jest.fn().mockResolvedValue(mockAllSettings),
        },
      };

      const result = await getAllSettings(mockTx as any);

      expect(mockTx.instructorBookingSettings.findMany).toHaveBeenCalled();
      expect(mockFindMany).not.toHaveBeenCalled();
      expect(result).toEqual(mockAllSettings);
    });
  });
});
