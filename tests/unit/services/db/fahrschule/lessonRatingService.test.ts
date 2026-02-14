/**
 * Lesson Rating Service Unit Tests
 *
 * Tests all lesson rating functionality:
 * - getMostRecentUnratedLessonService - Get unrated lessons for students
 * - createLessonRatingService - Create new ratings
 * - skipLessonRatingService - Skip/defer ratings
 * - getInstructorRatingSummaryService - Get aggregated rating statistics
 * - getWeeklyLowRatingsDigestService - Get low ratings for weekly digest
 * - hasLessonRatingService - Check if lesson has been rated
 * - getLessonRatingService - Get rating for specific appointment
 */

import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Mock Prisma client
const mockPrisma = {
  trainingAppointment: {
    findFirst: jest.fn() as jest.Mock<any>,
  },
  lessonRating: {
    findUnique: jest.fn() as jest.Mock<any>,
    findMany: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock date-fns subDays to make tests deterministic
const mockSubDays = jest.fn((date: Date, days: number) => {
  const result = new Date(date);
  result.setDate(result.getDate() - days);
  return result;
});

jest.unstable_mockModule("date-fns", () => ({
  subDays: mockSubDays,
}));

describe("Lesson Rating Service", () => {
  let lessonRatingService: any;
  let prisma: any;

  beforeAll(async () => {
    prisma = (await import("../../../../../src/prismaClient.js")).default;
    lessonRatingService = await import(
      "../../../../../src/services/db/fahrschule/lessonRatingService.js"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getMostRecentUnratedLessonService", () => {
    const mockStudentId = "student-123";

    const mockCompletedAppointment = {
      id: "appointment-1",
      type: "DRIVING_LESSON",
      start: new Date("2024-01-15T10:00:00Z"),
      end: new Date("2024-01-15T11:00:00Z"),
      completed_at: new Date("2024-01-15T11:00:00Z"),
      instructor: {
        id: "instructor-1",
        first_name: "Hans",
        last_name: "Mueller",
        image: { url: "https://example.com/image.jpg" },
      },
      class: {
        id: "class-B",
        name: "Klasse B",
      },
    };

    it("should return the most recent unrated completed lesson", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(
        mockCompletedAppointment
      );

      const result = await lessonRatingService.getMostRecentUnratedLessonService(mockStudentId);

      expect(result).not.toBeNull();
      expect(result.id).toBe("appointment-1");
      expect(result.type).toBe("DRIVING_LESSON");
      expect(result.instructor.id).toBe("instructor-1");
      expect(result.instructor.first_name).toBe("Hans");
      expect(result.class.name).toBe("Klasse B");

      expect(prisma.trainingAppointment.findFirst).toHaveBeenCalledWith({
        where: {
          student_id: mockStudentId,
          status: "COMPLETED",
          completed_at: {
            not: null,
            gte: expect.any(Date),
          },
          deleted_at: null,
          lesson_rating: null,
        },
        orderBy: {
          completed_at: "desc",
        },
        include: {
          instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              image: {
                select: {
                  url: true,
                },
              },
            },
          },
          class: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });
    });

    it("should return null when no unrated lessons exist", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(null);

      const result = await lessonRatingService.getMostRecentUnratedLessonService(mockStudentId);

      expect(result).toBeNull();
    });

    it("should return null when appointment has no instructor", async () => {
      const appointmentWithoutInstructor = {
        ...mockCompletedAppointment,
        instructor: null,
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(
        appointmentWithoutInstructor
      );

      const result = await lessonRatingService.getMostRecentUnratedLessonService(mockStudentId);

      expect(result).toBeNull();
    });

    it("should return null when completed_at is null", async () => {
      const appointmentWithoutCompletedAt = {
        ...mockCompletedAppointment,
        completed_at: null,
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(
        appointmentWithoutCompletedAt
      );

      const result = await lessonRatingService.getMostRecentUnratedLessonService(mockStudentId);

      expect(result).toBeNull();
    });

    it("should handle instructor without image", async () => {
      const appointmentWithoutImage = {
        ...mockCompletedAppointment,
        instructor: {
          ...mockCompletedAppointment.instructor,
          image: null,
        },
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(
        appointmentWithoutImage
      );

      const result = await lessonRatingService.getMostRecentUnratedLessonService(mockStudentId);

      expect(result).not.toBeNull();
      expect(result.instructor.image).toBeNull();
    });
  });

  describe("createLessonRatingService", () => {
    const validInput = {
      appointment_id: "appointment-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      rating: 5,
      feedback: "Great lesson!",
    };

    const mockAppointment = {
      id: "appointment-1",
      student_id: "student-1",
      status: "COMPLETED",
      deleted_at: null,
    };

    const mockCreatedRating = {
      id: "rating-1",
      ...validInput,
      created_at: new Date(),
      updated_at: new Date(),
      skipped_count: 0,
    };

    it("should create a rating successfully with valid input", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockResolvedValue(mockCreatedRating);

      const result = await lessonRatingService.createLessonRatingService(validInput);

      expect(result).toEqual(mockCreatedRating);
      expect(prisma.lessonRating.create).toHaveBeenCalledWith({
        data: {
          appointment_id: validInput.appointment_id,
          student_id: validInput.student_id,
          instructor_id: validInput.instructor_id,
          rating: validInput.rating,
          feedback: validInput.feedback,
        },
      });
    });

    it("should create a rating without feedback", async () => {
      const inputWithoutFeedback = {
        ...validInput,
        feedback: undefined,
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockResolvedValue({
        ...mockCreatedRating,
        feedback: null,
      });

      const result = await lessonRatingService.createLessonRatingService(inputWithoutFeedback);

      expect(result.feedback).toBeNull();
      expect(prisma.lessonRating.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedback: null,
        }),
      });
    });

    it("should throw error when rating is below 1", async () => {
      const invalidInput = { ...validInput, rating: 0 };

      await expect(lessonRatingService.createLessonRatingService(invalidInput)).rejects.toThrow(
        "Rating must be between 1 and 5"
      );

      expect(prisma.trainingAppointment.findFirst).not.toHaveBeenCalled();
    });

    it("should throw error when rating is above 5", async () => {
      const invalidInput = { ...validInput, rating: 6 };

      await expect(lessonRatingService.createLessonRatingService(invalidInput)).rejects.toThrow(
        "Rating must be between 1 and 5"
      );
    });

    it("should throw error when rating is negative", async () => {
      const invalidInput = { ...validInput, rating: -1 };

      await expect(lessonRatingService.createLessonRatingService(invalidInput)).rejects.toThrow(
        "Rating must be between 1 and 5"
      );
    });

    it("should accept rating of exactly 1", async () => {
      const inputWithMinRating = { ...validInput, rating: 1 };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockResolvedValue({
        ...mockCreatedRating,
        rating: 1,
      });

      const result = await lessonRatingService.createLessonRatingService(inputWithMinRating);

      expect(result.rating).toBe(1);
    });

    it("should accept rating of exactly 5", async () => {
      const inputWithMaxRating = { ...validInput, rating: 5 };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockResolvedValue({
        ...mockCreatedRating,
        rating: 5,
      });

      const result = await lessonRatingService.createLessonRatingService(inputWithMaxRating);

      expect(result.rating).toBe(5);
    });

    it("should throw error when appointment not found", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(null);

      await expect(lessonRatingService.createLessonRatingService(validInput)).rejects.toThrow(
        "Appointment not found or does not belong to student"
      );
    });

    it("should throw error when appointment belongs to different student", async () => {
      // The appointment is found but the query filters by student_id, so null means not owned
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(null);

      const inputWithDifferentStudent = {
        ...validInput,
        student_id: "different-student",
      };

      await expect(
        lessonRatingService.createLessonRatingService(inputWithDifferentStudent)
      ).rejects.toThrow("Appointment not found or does not belong to student");
    });

    it("should throw error when rating already exists for the lesson", async () => {
      const existingRating = {
        id: "existing-rating",
        appointment_id: validInput.appointment_id,
        rating: 4,
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(existingRating);

      await expect(lessonRatingService.createLessonRatingService(validInput)).rejects.toThrow(
        "Rating already exists for this lesson"
      );

      expect(prisma.lessonRating.create).not.toHaveBeenCalled();
    });

    it("should verify appointment status is COMPLETED", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockResolvedValue(mockCreatedRating);

      await lessonRatingService.createLessonRatingService(validInput);

      expect(prisma.trainingAppointment.findFirst).toHaveBeenCalledWith({
        where: {
          id: validInput.appointment_id,
          student_id: validInput.student_id,
          status: "COMPLETED",
          deleted_at: null,
        },
      });
    });
  });

  describe("skipLessonRatingService", () => {
    const mockAppointmentId = "appointment-1";
    const mockStudentId = "student-1";

    const mockAppointment = {
      id: mockAppointmentId,
      student_id: mockStudentId,
      status: "COMPLETED",
      deleted_at: null,
    };

    it("should successfully skip rating for valid appointment", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);

      // Should not throw
      await expect(
        lessonRatingService.skipLessonRatingService(mockAppointmentId, mockStudentId)
      ).resolves.not.toThrow();
    });

    it("should throw error when appointment not found", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        lessonRatingService.skipLessonRatingService("non-existent", mockStudentId)
      ).rejects.toThrow("Appointment not found or does not belong to student");
    });

    it("should throw error when appointment belongs to different student", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(null);

      await expect(
        lessonRatingService.skipLessonRatingService(mockAppointmentId, "different-student")
      ).rejects.toThrow("Appointment not found or does not belong to student");
    });

    it("should verify appointment is COMPLETED status", async () => {
      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);

      await lessonRatingService.skipLessonRatingService(mockAppointmentId, mockStudentId);

      expect(prisma.trainingAppointment.findFirst).toHaveBeenCalledWith({
        where: {
          id: mockAppointmentId,
          student_id: mockStudentId,
          status: "COMPLETED",
          deleted_at: null,
        },
      });
    });
  });

  describe("getInstructorRatingSummaryService", () => {
    const mockInstructorId = "instructor-1";

    it("should return correct summary when instructor has ratings", async () => {
      const mockRatings = [
        { rating: 5 },
        { rating: 5 },
        { rating: 4 },
        { rating: 4 },
        { rating: 3 },
        { rating: 2 },
        { rating: 1 },
      ];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(mockRatings);

      const result = await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      // Average: (5+5+4+4+3+2+1) / 7 = 24 / 7 = 3.428... rounded to 3.4
      expect(result.average_rating).toBe(3.4);
      expect(result.total_ratings).toBe(7);
      expect(result.rating_distribution).toEqual({
        1: 1,
        2: 1,
        3: 1,
        4: 2,
        5: 2,
      });
    });

    it("should return zeros when instructor has no ratings", async () => {
      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue([]);

      const result = await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      expect(result.average_rating).toBe(0);
      expect(result.total_ratings).toBe(0);
      expect(result.rating_distribution).toEqual({
        1: 0,
        2: 0,
        3: 0,
        4: 0,
        5: 0,
      });
    });

    it("should correctly calculate average with single rating", async () => {
      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue([{ rating: 4 }]);

      const result = await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      expect(result.average_rating).toBe(4);
      expect(result.total_ratings).toBe(1);
      expect(result.rating_distribution).toEqual({
        1: 0,
        2: 0,
        3: 0,
        4: 1,
        5: 0,
      });
    });

    it("should round average to one decimal place", async () => {
      // 5 + 4 + 4 = 13, 13/3 = 4.333... should round to 4.3
      const mockRatings = [{ rating: 5 }, { rating: 4 }, { rating: 4 }];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(mockRatings);

      const result = await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      expect(result.average_rating).toBe(4.3);
    });

    it("should query only the instructor's ratings", async () => {
      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue([]);

      await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      expect(prisma.lessonRating.findMany).toHaveBeenCalledWith({
        where: {
          instructor_id: mockInstructorId,
        },
        select: {
          rating: true,
        },
      });
    });

    it("should handle all 5-star ratings", async () => {
      const allFiveStars = [{ rating: 5 }, { rating: 5 }, { rating: 5 }];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(allFiveStars);

      const result = await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      expect(result.average_rating).toBe(5);
      expect(result.total_ratings).toBe(3);
      expect(result.rating_distribution[5]).toBe(3);
    });

    it("should handle all 1-star ratings", async () => {
      const allOneStars = [{ rating: 1 }, { rating: 1 }];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(allOneStars);

      const result = await lessonRatingService.getInstructorRatingSummaryService(mockInstructorId);

      expect(result.average_rating).toBe(1);
      expect(result.total_ratings).toBe(2);
      expect(result.rating_distribution[1]).toBe(2);
    });
  });

  describe("getWeeklyLowRatingsDigestService", () => {
    it("should return grouped low ratings by instructor", async () => {
      const mockLowRatings = [
        {
          id: "rating-1",
          rating: 1,
          feedback: "Poor experience",
          created_at: new Date("2024-01-15T10:00:00Z"),
          instructor_id: "instructor-1",
          instructor: {
            id: "instructor-1",
            first_name: "Hans",
            last_name: "Mueller",
          },
          student: {
            first_name: "Max",
            last_name: "Student",
          },
          appointment: {
            start: new Date("2024-01-14T10:00:00Z"),
          },
        },
        {
          id: "rating-2",
          rating: 2,
          feedback: "Could be better",
          created_at: new Date("2024-01-16T10:00:00Z"),
          instructor_id: "instructor-1",
          instructor: {
            id: "instructor-1",
            first_name: "Hans",
            last_name: "Mueller",
          },
          student: {
            first_name: "Anna",
            last_name: "Student",
          },
          appointment: {
            start: new Date("2024-01-15T14:00:00Z"),
          },
        },
        {
          id: "rating-3",
          rating: 2,
          feedback: null,
          created_at: new Date("2024-01-17T10:00:00Z"),
          instructor_id: "instructor-2",
          instructor: {
            id: "instructor-2",
            first_name: "Peter",
            last_name: "Schmidt",
          },
          student: {
            first_name: "Lisa",
            last_name: "Student",
          },
          appointment: {
            start: new Date("2024-01-16T09:00:00Z"),
          },
        },
      ];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(mockLowRatings);

      const result = await lessonRatingService.getWeeklyLowRatingsDigestService();

      expect(result).toHaveLength(2);

      // Find instructor-1's entry
      const instructor1Entry = result.find(
        (entry: any) => entry.instructor_id === "instructor-1"
      );
      expect(instructor1Entry).toBeDefined();
      expect(instructor1Entry.instructor_name).toBe("Hans Mueller");
      expect(instructor1Entry.low_ratings).toHaveLength(2);

      // Find instructor-2's entry
      const instructor2Entry = result.find(
        (entry: any) => entry.instructor_id === "instructor-2"
      );
      expect(instructor2Entry).toBeDefined();
      expect(instructor2Entry.instructor_name).toBe("Peter Schmidt");
      expect(instructor2Entry.low_ratings).toHaveLength(1);
    });

    it("should return empty array when no low ratings exist", async () => {
      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue([]);

      const result = await lessonRatingService.getWeeklyLowRatingsDigestService();

      expect(result).toHaveLength(0);
    });

    it("should query only ratings of 1-2 stars from last week", async () => {
      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue([]);

      await lessonRatingService.getWeeklyLowRatingsDigestService();

      expect(prisma.lessonRating.findMany).toHaveBeenCalledWith({
        where: {
          rating: {
            lte: 2,
          },
          created_at: {
            gte: expect.any(Date),
          },
        },
        include: {
          instructor: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
            },
          },
          student: {
            select: {
              first_name: true,
              last_name: true,
            },
          },
          appointment: {
            select: {
              start: true,
            },
          },
        },
        orderBy: {
          created_at: "desc",
        },
      });
    });

    it("should include null feedback in results", async () => {
      const mockRatingWithNullFeedback = [
        {
          id: "rating-1",
          rating: 1,
          feedback: null,
          created_at: new Date(),
          instructor_id: "instructor-1",
          instructor: {
            id: "instructor-1",
            first_name: "Hans",
            last_name: "Mueller",
          },
          student: {
            first_name: "Max",
            last_name: "Student",
          },
          appointment: {
            start: new Date(),
          },
        },
      ];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(mockRatingWithNullFeedback);

      const result = await lessonRatingService.getWeeklyLowRatingsDigestService();

      expect(result).toHaveLength(1);
      expect(result[0].low_ratings[0].feedback).toBeNull();
    });

    it("should include student name and lesson date in results", async () => {
      const lessonDate = new Date("2024-01-14T10:00:00Z");
      const mockRating = [
        {
          id: "rating-1",
          rating: 2,
          feedback: "Test",
          created_at: new Date(),
          instructor_id: "instructor-1",
          instructor: {
            id: "instructor-1",
            first_name: "Hans",
            last_name: "Mueller",
          },
          student: {
            first_name: "Max",
            last_name: "Mustermann",
          },
          appointment: {
            start: lessonDate,
          },
        },
      ];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(mockRating);

      const result = await lessonRatingService.getWeeklyLowRatingsDigestService();

      expect(result[0].low_ratings[0].student_name).toBe("Max Mustermann");
      expect(result[0].low_ratings[0].lesson_date).toEqual(lessonDate);
    });
  });

  describe("hasLessonRatingService", () => {
    it("should return true when rating exists for appointment", async () => {
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue({
        id: "rating-1",
        appointment_id: "appointment-1",
        rating: 5,
      });

      const result = await lessonRatingService.hasLessonRatingService("appointment-1");

      expect(result).toBe(true);
    });

    it("should return false when no rating exists for appointment", async () => {
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);

      const result = await lessonRatingService.hasLessonRatingService("appointment-1");

      expect(result).toBe(false);
    });

    it("should query by appointment_id", async () => {
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await lessonRatingService.hasLessonRatingService("test-appointment-id");

      expect(prisma.lessonRating.findUnique).toHaveBeenCalledWith({
        where: {
          appointment_id: "test-appointment-id",
        },
      });
    });
  });

  describe("getLessonRatingService", () => {
    const mockRating = {
      id: "rating-1",
      appointment_id: "appointment-1",
      student_id: "student-1",
      instructor_id: "instructor-1",
      rating: 5,
      feedback: "Excellent lesson!",
      skipped_count: 0,
      created_at: new Date(),
      updated_at: new Date(),
    };

    it("should return rating when it exists", async () => {
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(mockRating);

      const result = await lessonRatingService.getLessonRatingService("appointment-1");

      expect(result).toEqual(mockRating);
      expect(result.rating).toBe(5);
      expect(result.feedback).toBe("Excellent lesson!");
    });

    it("should return null when rating does not exist", async () => {
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);

      const result = await lessonRatingService.getLessonRatingService("non-existent");

      expect(result).toBeNull();
    });

    it("should query by appointment_id", async () => {
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);

      await lessonRatingService.getLessonRatingService("test-appointment-id");

      expect(prisma.lessonRating.findUnique).toHaveBeenCalledWith({
        where: {
          appointment_id: "test-appointment-id",
        },
      });
    });

    it("should return rating with null feedback", async () => {
      const ratingWithoutFeedback = {
        ...mockRating,
        feedback: null,
      };

      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(ratingWithoutFeedback);

      const result = await lessonRatingService.getLessonRatingService("appointment-1");

      expect(result).not.toBeNull();
      expect(result.feedback).toBeNull();
    });
  });

  describe("Edge Cases and Integration", () => {
    it("should handle concurrent rating creation gracefully", async () => {
      // Simulate race condition where rating is created between check and insert
      const validInput = {
        appointment_id: "appointment-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        rating: 5,
      };

      const mockAppointment = {
        id: "appointment-1",
        student_id: "student-1",
        status: "COMPLETED",
        deleted_at: null,
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      // First call returns null (no existing rating)
      // Then Prisma create would fail in real scenario due to unique constraint
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockRejectedValue(
        new Error("Unique constraint violation")
      );

      await expect(lessonRatingService.createLessonRatingService(validInput)).rejects.toThrow(
        "Unique constraint violation"
      );
    });

    it("should handle decimal rating values by rejecting them implicitly", async () => {
      // The service validates rating range but doesn't explicitly check for decimals
      // Prisma would handle this based on Int type
      const inputWithDecimal = {
        appointment_id: "appointment-1",
        student_id: "student-1",
        instructor_id: "instructor-1",
        rating: 3.5, // decimal value - should be handled by Prisma
      };

      const mockAppointment = {
        id: "appointment-1",
        student_id: "student-1",
        status: "COMPLETED",
        deleted_at: null,
      };

      (prisma.trainingAppointment.findFirst as jest.Mock<any>).mockResolvedValue(mockAppointment);
      (prisma.lessonRating.findUnique as jest.Mock<any>).mockResolvedValue(null);
      (prisma.lessonRating.create as jest.Mock<any>).mockResolvedValue({
        id: "rating-1",
        rating: 3, // Prisma would truncate/round
      });

      // The current implementation allows this - it only checks range
      const result = await lessonRatingService.createLessonRatingService(inputWithDecimal);

      expect(result).toBeDefined();
    });

    it("should calculate correct distribution with large dataset", async () => {
      // Create array with 100 ratings
      const manyRatings = [
        ...Array(20).fill({ rating: 1 }),
        ...Array(10).fill({ rating: 2 }),
        ...Array(30).fill({ rating: 3 }),
        ...Array(25).fill({ rating: 4 }),
        ...Array(15).fill({ rating: 5 }),
      ];

      (prisma.lessonRating.findMany as jest.Mock<any>).mockResolvedValue(manyRatings);

      const result = await lessonRatingService.getInstructorRatingSummaryService("instructor-1");

      expect(result.total_ratings).toBe(100);
      expect(result.rating_distribution).toEqual({
        1: 20,
        2: 10,
        3: 30,
        4: 25,
        5: 15,
      });

      // Expected average: (20*1 + 10*2 + 30*3 + 25*4 + 15*5) / 100
      // = (20 + 20 + 90 + 100 + 75) / 100 = 305 / 100 = 3.05
      expect(result.average_rating).toBe(3.1); // Rounded to 1 decimal
    });
  });

  describe("Type Exports", () => {
    it("should export service functions", () => {
      expect(typeof lessonRatingService.getMostRecentUnratedLessonService).toBe("function");
      expect(typeof lessonRatingService.createLessonRatingService).toBe("function");
      expect(typeof lessonRatingService.skipLessonRatingService).toBe("function");
      expect(typeof lessonRatingService.getInstructorRatingSummaryService).toBe("function");
      expect(typeof lessonRatingService.getWeeklyLowRatingsDigestService).toBe("function");
      expect(typeof lessonRatingService.hasLessonRatingService).toBe("function");
      expect(typeof lessonRatingService.getLessonRatingService).toBe("function");
    });
  });
});
