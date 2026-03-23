import { jest } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  instructorBookingSettings: {
    findFirst: jest.fn() as jest.Mock<any>,
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
    upsert: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock companySettings (getSchedulingDefaults is called by getOrCreateSettings)
jest.unstable_mockModule("../../../../../src/services/db/fahrschule/companySettings.js", () => ({
  getSchedulingDefaults: jest.fn().mockResolvedValue({
    defaultLessonDurationMinutes: 90,
    bufferMinutesBetweenLessons: 0,
    bookingRequestExpiryHours: 24,
    bookingWindowDays: 14,
    minimumNoticeHours: 0,
  }),
}));

// Import service after mocking
const {
  getOrCreateSettings,
  getSettings,
  updateSettings,
  deleteSettings,
  getAllSettings,
} = await import(
  "../../../../../src/services/db/fahrschule/instructorBookingSettings.js"
);

describe("Instructor Booking Settings Service Tests", () => {
  const mockSettings = {
    id: "settings-1",
    instructor_id: "instructor-1",
    auto_approve: false,
    request_expiry_hours: 24,
    booking_window_days: 14,
    min_notice_hours: 0,
    created_at: new Date(),
    updated_at: new Date(),
    deleted_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getOrCreateSettings", () => {
    it("should return existing settings when found", async () => {
      mockPrisma.instructorBookingSettings.findFirst.mockResolvedValue(mockSettings);

      const result = await getOrCreateSettings("instructor-1");

      expect(mockPrisma.instructorBookingSettings.findFirst).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-1", deleted_at: null },
      });
      expect(result).toEqual(mockSettings);
      expect(mockPrisma.instructorBookingSettings.create).not.toHaveBeenCalled();
    });

    it("should create default settings when none exist", async () => {
      const newSettings = {
        ...mockSettings,
        id: "settings-new",
      };
      mockPrisma.instructorBookingSettings.findFirst.mockResolvedValue(null);
      mockPrisma.instructorBookingSettings.create.mockResolvedValue(newSettings);

      const result = await getOrCreateSettings("instructor-1");

      expect(mockPrisma.instructorBookingSettings.create).toHaveBeenCalledWith({
        data: {
          instructor_id: "instructor-1",
          auto_approve: false,
          request_expiry_hours: 24,
          booking_window_days: 14,
          min_notice_hours: 0,
        },
      });
      expect(result).toEqual(newSettings);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        instructorBookingSettings: {
          findFirst: jest.fn().mockResolvedValue(mockSettings),
          create: jest.fn(),
        },
      };

      await getOrCreateSettings("instructor-1", txClient as any);

      expect(txClient.instructorBookingSettings.findFirst).toHaveBeenCalled();
      expect(mockPrisma.instructorBookingSettings.findFirst).not.toHaveBeenCalled();
    });
  });

  describe("getSettings", () => {
    it("should return settings when found", async () => {
      mockPrisma.instructorBookingSettings.findUnique.mockResolvedValue(mockSettings);

      const result = await getSettings("instructor-1");

      expect(mockPrisma.instructorBookingSettings.findUnique).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-1", deleted_at: null },
      });
      expect(result).toEqual(mockSettings);
    });

    it("should return null when settings not found", async () => {
      mockPrisma.instructorBookingSettings.findUnique.mockResolvedValue(null);

      const result = await getSettings("nonexistent-instructor");

      expect(result).toBeNull();
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        instructorBookingSettings: {
          findUnique: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      await getSettings("instructor-1", txClient as any);

      expect(txClient.instructorBookingSettings.findUnique).toHaveBeenCalled();
    });
  });

  describe("updateSettings", () => {
    it("should upsert settings with provided data", async () => {
      const updateData = {
        auto_approve: true,
        request_expiry_hours: 48,
      };
      const updatedSettings = { ...mockSettings, ...updateData };
      mockPrisma.instructorBookingSettings.upsert.mockResolvedValue(updatedSettings);

      const result = await updateSettings("instructor-1", updateData);

      expect(mockPrisma.instructorBookingSettings.upsert).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-1" },
        update: {
          ...updateData,
          updated_at: expect.any(Date),
        },
        create: {
          instructor_id: "instructor-1",
          auto_approve: true,
          request_expiry_hours: 48,
          booking_window_days: 14,
          min_notice_hours: 0,
        },
      });
      expect(result).toEqual(updatedSettings);
    });

    it("should use default values for create when not provided", async () => {
      const updateData = { auto_approve: true };
      mockPrisma.instructorBookingSettings.upsert.mockResolvedValue(mockSettings);

      await updateSettings("instructor-1", updateData);

      const upsertCall = mockPrisma.instructorBookingSettings.upsert.mock.calls[0][0];
      expect(upsertCall.create.request_expiry_hours).toBe(24);
      expect(upsertCall.create.booking_window_days).toBe(14);
      expect(upsertCall.create.min_notice_hours).toBe(0);
    });

    it("should handle partial updates", async () => {
      const updateData = { min_notice_hours: 2 };
      mockPrisma.instructorBookingSettings.upsert.mockResolvedValue({
        ...mockSettings,
        min_notice_hours: 2,
      });

      const result = await updateSettings("instructor-1", updateData);

      expect(result.min_notice_hours).toBe(2);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        instructorBookingSettings: {
          upsert: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      await updateSettings("instructor-1", { auto_approve: true }, txClient as any);

      expect(txClient.instructorBookingSettings.upsert).toHaveBeenCalled();
    });
  });

  describe("deleteSettings", () => {
    it("should soft delete settings by setting deleted_at", async () => {
      const deletedSettings = { ...mockSettings, deleted_at: new Date() };
      mockPrisma.instructorBookingSettings.findUnique.mockResolvedValue(mockSettings);
      mockPrisma.instructorBookingSettings.update.mockResolvedValue(deletedSettings);

      const result = await deleteSettings("instructor-1");

      expect(mockPrisma.instructorBookingSettings.findUnique).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-1" },
      });
      expect(mockPrisma.instructorBookingSettings.update).toHaveBeenCalledWith({
        where: { instructor_id: "instructor-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result).toEqual(deletedSettings);
    });

    it("should return null when settings do not exist", async () => {
      mockPrisma.instructorBookingSettings.findUnique.mockResolvedValue(null);

      const result = await deleteSettings("nonexistent-instructor");

      expect(result).toBeNull();
      expect(mockPrisma.instructorBookingSettings.update).not.toHaveBeenCalled();
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        instructorBookingSettings: {
          findUnique: jest.fn().mockResolvedValue(mockSettings),
          update: jest.fn().mockResolvedValue(mockSettings),
        },
      };

      await deleteSettings("instructor-1", txClient as any);

      expect(txClient.instructorBookingSettings.findUnique).toHaveBeenCalled();
      expect(txClient.instructorBookingSettings.update).toHaveBeenCalled();
    });
  });

  describe("getAllSettings", () => {
    it("should return all active settings with instructor details", async () => {
      const allSettings = [
        {
          ...mockSettings,
          instructor: {
            id: "instructor-1",
            first_name: "John",
            last_name: "Doe",
            email: "john@example.com",
          },
        },
        {
          ...mockSettings,
          id: "settings-2",
          instructor_id: "instructor-2",
          instructor: {
            id: "instructor-2",
            first_name: "Jane",
            last_name: "Smith",
            email: "jane@example.com",
          },
        },
      ];
      mockPrisma.instructorBookingSettings.findMany.mockResolvedValue(allSettings);

      const result = await getAllSettings();

      expect(mockPrisma.instructorBookingSettings.findMany).toHaveBeenCalledWith({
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
      expect(result[0].instructor).toBeDefined();
    });

    it("should return empty array when no settings exist", async () => {
      mockPrisma.instructorBookingSettings.findMany.mockResolvedValue([]);

      const result = await getAllSettings();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        instructorBookingSettings: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      await getAllSettings(txClient as any);

      expect(txClient.instructorBookingSettings.findMany).toHaveBeenCalled();
    });
  });
});
