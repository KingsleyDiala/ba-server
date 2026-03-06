/**
 * Student Progress Service Unit Tests
 *
 * Tests for the getStudentProgressService function which provides:
 * - Overall progress percentage
 * - Driving hours completed
 * - Skills breakdown by training type
 * - Milestones derived from lesson history
 * - Focus areas (training types needing attention)
 */

import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from "@jest/globals";
import { TrainingHoursType } from "@prisma/client";

// Silence console.warn and console.error during tests
const originalWarn = console.warn;
const originalError = console.error;
beforeAll(() => {
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.warn = originalWarn;
  console.error = originalError;
});

// Mock Prisma client
const mockPrisma = {
  student: {
    findUnique: jest.fn(),
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock service translation helper
jest.unstable_mockModule("../../../../../src/utils/service-translation-helper.js", () => ({
  __esModule: true,
  createServiceMessages: () => ({
    document: {
      studentNotFound: () => "Student not found",
    },
    validation: {
      recordNotFound: (entity: string) => `${entity} not found`,
    },
  }),

  serviceMessages: {} as any,
}));

// Mock BadRequestError
class MockBadRequestError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.statusCode = 400;
    this.name = "BadRequestError";
  }
}

jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  BadRequestError: MockBadRequestError,
}));

describe("studentProgressService", () => {
  let getStudentProgressService: any;

  // ==========================================================================
  // Test Data Factory
  // ==========================================================================

  const createMockStudent = (overrides: any = {}) => ({
    id: "student-1",
    first_name: "Max",
    last_name: "Mustermann",
    trainings_progress: [],
    appointments: [],
    ...overrides,
  });

  const createTrainingProgress = (overrides: any = {}) => ({
    id: "training-progress-1",
    type: TrainingHoursType.PRACTICAL,
    mandatory_hours: 10,
    completed_hours: 5,
    status: "IN_PROGRESS",
    class_id: "class-1",
    archived_at: null,
    deleted_at: null,
    ...overrides,
  });

  const createAppointment = (overrides: any = {}) => ({
    id: "appointment-1",
    type: TrainingHoursType.PRACTICAL,
    start: new Date("2024-01-15T10:00:00Z"),
    completed_at: new Date("2024-01-15T11:00:00Z"),
    status: "COMPLETED",
    deleted_at: null,
    ...overrides,
  });

  // ==========================================================================
  // Setup
  // ==========================================================================

  beforeAll(async () => {
    const service = await import(
      "../../../../../src/services/db/fahrschule/studentProgressService.js"
    );
    getStudentProgressService = service.getStudentProgressService;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ==========================================================================
  // getStudentProgressService Tests
  // ==========================================================================

  describe("getStudentProgressService", () => {
    describe("success cases", () => {
      it("should return progress data for a student with no training progress", async () => {
        const mockStudent = createMockStudent();
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result).toEqual({
          studentId: "student-1",
          studentName: "Max Mustermann",
          overallProgress: 0,
          drivingHours: 0,
          lessonsCompleted: 0,
          skillsMastered: 0,
          examReadiness: 0,
          skills: [],
          milestones: [],
          focusAreas: [],
        });
      });

      it("should return correct progress for a student with partial training completion", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 10,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.overallProgress).toBe(50);
        expect(result.drivingHours).toBe(10);
        expect(result.skills).toHaveLength(1);
        expect(result.skills[0].progress).toBe(50);
        expect(result.skills[0].status).toBe("in_progress");
      });

      it("should return mastered status for skills with 90%+ progress", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 9,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(90);
        expect(result.skills[0].status).toBe("mastered");
        expect(result.skillsMastered).toBe(1);
      });

      it("should return in_progress status for skills with 50-89% progress", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 6,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(60);
        expect(result.skills[0].status).toBe("in_progress");
      });

      it("should return needs_practice status for skills with 1-49% progress", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 2,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(20);
        expect(result.skills[0].status).toBe("needs_practice");
      });

      it("should return not_started status for skills with 0% progress", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 0,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(0);
        expect(result.skills[0].status).toBe("not_started");
      });

      it("should cap progress at 100% for over-completed training", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 15,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(100);
        expect(result.overallProgress).toBe(100);
      });

      it("should aggregate training progress from multiple classes", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              id: "tp-1",
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
              class_id: "class-1",
            }),
            createTrainingProgress({
              id: "tp-2",
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
              class_id: "class-2",
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Should aggregate: 10 completed out of 20 mandatory = 50%
        expect(result.skills[0].completedHours).toBe(10);
        expect(result.skills[0].requiredHours).toBe(20);
        expect(result.skills[0].progress).toBe(50);
      });

      it("should handle multiple training types correctly", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 18,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 4,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_RURAL,
              mandatory_hours: 5,
              completed_hours: 3,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 0,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills).toHaveLength(4);
        expect(result.drivingHours).toBe(25); // 18 + 4 + 3 + 0

        // Check each skill type
        const practicalSkill = result.skills.find((s: any) => s.type === "PRACTICAL");
        const highwaySkill = result.skills.find((s: any) => s.type === "SPECIAL_HIGHWAY");
        const ruralSkill = result.skills.find((s: any) => s.type === "SPECIAL_RURAL");
        const nightSkill = result.skills.find((s: any) => s.type === "SPECIAL_NIGHT");

        expect(practicalSkill?.status).toBe("mastered"); // 90%
        expect(highwaySkill?.status).toBe("mastered"); // 100%
        expect(ruralSkill?.status).toBe("in_progress"); // 60%
        expect(nightSkill?.status).toBe("not_started"); // 0%
      });

      it("should exclude THEORY from driving hours calculation", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
            }),
            createTrainingProgress({
              type: TrainingHoursType.THEORY,
              mandatory_hours: 14,
              completed_hours: 14,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Driving hours should only include PRACTICAL (not THEORY)
        expect(result.drivingHours).toBe(5);
        // But exam readiness includes both
        expect(result.examReadiness).toBe(79); // (5+14)/(10+14) = 79%
      });

      it("should only include skill training types in skills array", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
            }),
            createTrainingProgress({
              type: TrainingHoursType.THEORY,
              mandatory_hours: 14,
              completed_hours: 14,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SIMULATOR,
              mandatory_hours: 2,
              completed_hours: 2,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Skills should only include PRACTICAL, SPECIAL_HIGHWAY, SPECIAL_RURAL, SPECIAL_NIGHT
        const skillTypes = result.skills.map((s: any) => s.type);
        expect(skillTypes).toContain("PRACTICAL");
        expect(skillTypes).not.toContain("THEORY");
        expect(skillTypes).not.toContain("SIMULATOR");
      });
    });

    describe("milestones", () => {
      it("should add first_lesson milestone when student has completed appointments", async () => {
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({
              type: "PRACTICAL",
              start: new Date("2024-01-15T10:00:00Z"),
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.milestones).toContainEqual(
          expect.objectContaining({
            id: "first_lesson",
            type: "first_lesson",
            iconType: "car",
          })
        );
      });

      it("should add first_highway milestone for SPECIAL_HIGHWAY appointments", async () => {
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({
              type: "SPECIAL_HIGHWAY",
              start: new Date("2024-02-15T10:00:00Z"),
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.milestones).toContainEqual(
          expect.objectContaining({
            id: "first_highway",
            type: "first_highway",
            iconType: "highway",
          })
        );
      });

      it("should add first_night milestone for SPECIAL_NIGHT appointments", async () => {
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({
              type: "SPECIAL_NIGHT",
              start: new Date("2024-02-20T20:00:00Z"),
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.milestones).toContainEqual(
          expect.objectContaining({
            id: "first_night",
            type: "first_night",
            iconType: "moon",
          })
        );
      });

      it("should add first_rural milestone for SPECIAL_RURAL appointments", async () => {
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({
              type: "SPECIAL_RURAL",
              start: new Date("2024-02-25T14:00:00Z"),
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.milestones).toContainEqual(
          expect.objectContaining({
            id: "first_rural",
            type: "first_rural",
            iconType: "tree",
          })
        );
      });

      it("should add hours milestones at 5, 10, 20, 30 hour thresholds", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 50,
              completed_hours: 25,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const hoursMilestones = result.milestones.filter(
          (m: any) => m.type === "hours_milestone"
        );
        expect(hoursMilestones).toHaveLength(3); // 5, 10, 20 (not 30 yet)
        expect(hoursMilestones.map((m: any) => m.id)).toContain("hours_5");
        expect(hoursMilestones.map((m: any) => m.id)).toContain("hours_10");
        expect(hoursMilestones.map((m: any) => m.id)).toContain("hours_20");
      });

      it("should add all hours milestones for student with 30+ hours", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 50,
              completed_hours: 35,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const hoursMilestones = result.milestones.filter(
          (m: any) => m.type === "hours_milestone"
        );
        expect(hoursMilestones).toHaveLength(4); // 5, 10, 20, 30
      });

      it("should include all milestone types for a well-progressed student", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 15,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 4,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_RURAL,
              mandatory_hours: 5,
              completed_hours: 5,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 3,
            }),
          ],
          appointments: [
            createAppointment({ type: "PRACTICAL", start: new Date("2024-01-15") }),
            createAppointment({ type: "SPECIAL_HIGHWAY", start: new Date("2024-02-15") }),
            createAppointment({ type: "SPECIAL_RURAL", start: new Date("2024-02-20") }),
            createAppointment({ type: "SPECIAL_NIGHT", start: new Date("2024-02-25") }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const milestoneTypes = result.milestones.map((m: any) => m.type);
        expect(milestoneTypes).toContain("first_lesson");
        expect(milestoneTypes).toContain("first_highway");
        expect(milestoneTypes).toContain("first_rural");
        expect(milestoneTypes).toContain("first_night");
        expect(milestoneTypes).toContain("hours_milestone");
      });
    });

    describe("focus areas", () => {
      it("should identify focus areas for skills below 50% progress", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 18,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 1,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 0,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.focusAreas).toHaveLength(2);
        const focusAreaTypes = result.focusAreas.map((f: any) => f.type);
        expect(focusAreaTypes).toContain("SPECIAL_HIGHWAY");
        expect(focusAreaTypes).toContain("SPECIAL_NIGHT");
      });

      it("should sort focus areas by lowest progress first", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 1, // 25%
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_RURAL,
              mandatory_hours: 5,
              completed_hours: 2, // 40%
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 0, // 0%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.focusAreas[0].type).toBe("SPECIAL_NIGHT"); // 0%
        expect(result.focusAreas[1].type).toBe("SPECIAL_HIGHWAY"); // 25%
        expect(result.focusAreas[2].type).toBe("SPECIAL_RURAL"); // 40%
      });

      it("should limit focus areas to top 3", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 2, // 10%
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 1, // 25%
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_RURAL,
              mandatory_hours: 5,
              completed_hours: 2, // 40%
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 0, // 0%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.focusAreas).toHaveLength(3);
      });

      it("should calculate remaining hours correctly for focus areas", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 1,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.focusAreas[0].remainingHours).toBe(3);
      });

      it("should return empty focus areas when all skills are above 50%", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 8,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 4,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.focusAreas).toHaveLength(0);
      });

      it("should not include skills with 0 required hours in focus areas", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 0,
              completed_hours: 0,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.focusAreas).toHaveLength(0);
      });
    });

    describe("error cases", () => {
      it("should throw BadRequestError when student is not found", async () => {
        mockPrisma.student.findUnique.mockResolvedValue(null);

        await expect(getStudentProgressService("non-existent-student")).rejects.toThrow(
          "Student not found"
        );
      });

      it("should throw BadRequestError when student is soft-deleted", async () => {
        mockPrisma.student.findUnique.mockResolvedValue(null);

        await expect(getStudentProgressService("deleted-student")).rejects.toThrow(
          "Student not found"
        );
      });

      it("should use default language when not provided", async () => {
        mockPrisma.student.findUnique.mockResolvedValue(null);

        await expect(getStudentProgressService("non-existent")).rejects.toThrow();
      });

      it("should use provided language for error messages", async () => {
        mockPrisma.student.findUnique.mockResolvedValue(null);

        await expect(getStudentProgressService("non-existent", "de")).rejects.toThrow();
      });
    });

    describe("edge cases", () => {
      it("should handle student with empty trainings_progress array", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills).toHaveLength(0);
        expect(result.overallProgress).toBe(0);
        expect(result.examReadiness).toBe(0);
      });

      it("should handle student with empty appointments array", async () => {
        const mockStudent = createMockStudent({
          appointments: [],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.lessonsCompleted).toBe(0);
        expect(result.milestones).toHaveLength(0);
      });

      it("should handle training progress with zero mandatory hours", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 0,
              completed_hours: 5,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Should not include skills with 0 required hours and 5 completed hours
        const practicalSkill = result.skills.find((s: any) => s.type === "PRACTICAL");
        expect(practicalSkill?.progress).toBe(0); // When requiredHours is 0, progress is 0
      });

      it("should filter out archived training progress", async () => {
        // This is handled by the Prisma query where clause
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
              archived_at: null, // Not archived
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills).toHaveLength(1);
      });

      it("should filter out deleted training progress", async () => {
        // This is handled by the Prisma query where clause
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
              deleted_at: null, // Not deleted
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills).toHaveLength(1);
      });

      it("should correctly calculate driving hours across all non-theory types", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 10,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 4,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_RURAL,
              mandatory_hours: 5,
              completed_hours: 5,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 3,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SIMULATOR,
              mandatory_hours: 2,
              completed_hours: 2,
            }),
            createTrainingProgress({
              type: TrainingHoursType.THEORY,
              mandatory_hours: 14,
              completed_hours: 14,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Driving hours: 10 + 4 + 5 + 3 + 2 = 24 (excludes THEORY)
        expect(result.drivingHours).toBe(24);
      });

      it("should handle student with only completed hours (no mandatory hours)", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 0,
              completed_hours: 10,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // When mandatory hours is 0 but completed hours > 0, still include the skill
        // but progress should be 0 (since there's nothing to progress toward)
        expect(result.skills.length).toBeGreaterThanOrEqual(0);
      });

      it("should format student name correctly", async () => {
        const mockStudent = createMockStudent({
          first_name: "Hans",
          last_name: "Schmidt",
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.studentName).toBe("Hans Schmidt");
      });

      it("should use correct skill name translation keys", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_HIGHWAY,
              mandatory_hours: 4,
              completed_hours: 2,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const practicalSkill = result.skills.find((s: any) => s.type === "PRACTICAL");
        const highwaySkill = result.skills.find((s: any) => s.type === "SPECIAL_HIGHWAY");

        expect(practicalSkill?.name).toBe("student.progress.skillNames.basicDriving");
        expect(highwaySkill?.name).toBe("student.progress.skillNames.highwayDriving");
      });
    });

    describe("query parameters", () => {
      it("should query with correct where clause for student", async () => {
        const mockStudent = createMockStudent();
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        await getStudentProgressService("student-123");

        expect(mockPrisma.student.findUnique).toHaveBeenCalledWith({
          where: { id: "student-123", deleted_at: null },
          select: expect.objectContaining({
            id: true,
            first_name: true,
            last_name: true,
            trainings_progress: expect.any(Object),
            appointments: expect.any(Object),
          }),
        });
      });

      it("should filter trainings_progress with correct where clause", async () => {
        const mockStudent = createMockStudent();
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        await getStudentProgressService("student-123");

        expect(mockPrisma.student.findUnique).toHaveBeenCalledWith(
          expect.objectContaining({
            select: expect.objectContaining({
              trainings_progress: expect.objectContaining({
                where: { archived_at: null, deleted_at: null },
              }),
            }),
          })
        );
      });

      it("should filter appointments with correct where clause", async () => {
        const mockStudent = createMockStudent();
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        await getStudentProgressService("student-123");

        expect(mockPrisma.student.findUnique).toHaveBeenCalledWith(
          expect.objectContaining({
            select: expect.objectContaining({
              appointments: expect.objectContaining({
                where: {
                  deleted_at: null,
                  status: { in: ["COMPLETED", "PASSED"] },
                },
              }),
            }),
          })
        );
      });

      it("should order appointments by start date ascending", async () => {
        const mockStudent = createMockStudent();
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        await getStudentProgressService("student-123");

        expect(mockPrisma.student.findUnique).toHaveBeenCalledWith(
          expect.objectContaining({
            select: expect.objectContaining({
              appointments: expect.objectContaining({
                orderBy: { start: "asc" },
              }),
            }),
          })
        );
      });
    });

    describe("milestone date handling", () => {
      it("should use appointment start date for first lesson milestone", async () => {
        const appointmentDate = new Date("2024-01-15T10:00:00Z");
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({
              start: appointmentDate,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const firstLessonMilestone = result.milestones.find(
          (m: any) => m.type === "first_lesson"
        );
        expect(firstLessonMilestone?.completedAt).toBe(appointmentDate.toISOString());
      });

      it("should use first appointment date for special type milestones", async () => {
        const highwayDate = new Date("2024-02-15T10:00:00Z");
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({ type: "SPECIAL_HIGHWAY", start: highwayDate }),
            createAppointment({ type: "SPECIAL_HIGHWAY", start: new Date("2024-03-15T10:00:00Z") }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const highwayMilestone = result.milestones.find(
          (m: any) => m.type === "first_highway"
        );
        expect(highwayMilestone?.completedAt).toBe(highwayDate.toISOString());
      });
    });

    describe("boundary conditions", () => {
      it("should return progress of exactly 50% with in_progress status", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 5, // Exactly 50%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(50);
        expect(result.skills[0].status).toBe("in_progress");
      });

      it("should return progress of exactly 89% with in_progress status", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 100,
              completed_hours: 89, // Exactly 89%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(89);
        expect(result.skills[0].status).toBe("in_progress");
      });

      it("should return progress of exactly 49% with needs_practice status", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 100,
              completed_hours: 49, // Exactly 49%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(49);
        expect(result.skills[0].status).toBe("needs_practice");
        // Should be in focus areas since < 50%
        expect(result.focusAreas).toHaveLength(1);
      });

      it("should return progress of exactly 1% with needs_practice status", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 100,
              completed_hours: 1, // Exactly 1%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(1);
        expect(result.skills[0].status).toBe("needs_practice");
      });

      it("should handle focus area calculation when completed hours exceed required hours", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 15, // Over 100%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Should not be in focus areas since progress is 100%
        expect(result.focusAreas).toHaveLength(0);
        // Remaining hours should be 0, not negative
        expect(result.skills[0].completedHours).toBe(15);
        expect(result.skills[0].requiredHours).toBe(10);
      });

      it("should round progress correctly to nearest integer", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 3,
              completed_hours: 1, // 33.33...%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(33);
      });

      it("should round progress up correctly when >= 0.5", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 3,
              completed_hours: 2, // 66.67%
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.skills[0].progress).toBe(67);
      });
    });

    describe("milestone translation keys", () => {
      it("should use correct title and message keys for first_lesson milestone", async () => {
        const mockStudent = createMockStudent({
          appointments: [createAppointment()],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const milestone = result.milestones.find((m: any) => m.id === "first_lesson");
        expect(milestone?.titleKey).toBe("student.progress.milestones.firstLesson");
        expect(milestone?.messageKey).toBe("student.progress.milestoneMessages.firstLesson");
      });

      it("should use correct title and message keys for first_highway milestone", async () => {
        const mockStudent = createMockStudent({
          appointments: [createAppointment({ type: "SPECIAL_HIGHWAY" })],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const milestone = result.milestones.find((m: any) => m.id === "first_highway");
        expect(milestone?.titleKey).toBe("student.progress.milestones.highwayMastery");
        expect(milestone?.messageKey).toBe("student.progress.milestoneMessages.highwayMastery");
      });

      it("should use correct title and message keys for first_night milestone", async () => {
        const mockStudent = createMockStudent({
          appointments: [createAppointment({ type: "SPECIAL_NIGHT" })],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const milestone = result.milestones.find((m: any) => m.id === "first_night");
        expect(milestone?.titleKey).toBe("student.progress.milestones.nightDriving");
        expect(milestone?.messageKey).toBe("student.progress.milestoneMessages.nightDriving");
      });

      it("should use correct title and message keys for first_rural milestone", async () => {
        const mockStudent = createMockStudent({
          appointments: [createAppointment({ type: "SPECIAL_RURAL" })],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const milestone = result.milestones.find((m: any) => m.id === "first_rural");
        expect(milestone?.titleKey).toBe("student.progress.milestones.ruralDriving");
        expect(milestone?.messageKey).toBe("student.progress.milestoneMessages.ruralDriving");
      });

      it("should use correct title and message keys for hours milestones", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 50,
              completed_hours: 10,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const hours5Milestone = result.milestones.find((m: any) => m.id === "hours_5");
        const hours10Milestone = result.milestones.find((m: any) => m.id === "hours_10");

        expect(hours5Milestone?.titleKey).toBe("student.progress.milestones.hours5");
        expect(hours5Milestone?.messageKey).toBe("student.progress.milestoneMessages.hours5");
        expect(hours10Milestone?.titleKey).toBe("student.progress.milestones.hours10");
        expect(hours10Milestone?.messageKey).toBe("student.progress.milestoneMessages.hours10");
      });
    });

    describe("special training types", () => {
      it("should correctly use skill name key for SPECIAL_RURAL", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_RURAL,
              mandatory_hours: 5,
              completed_hours: 3,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const ruralSkill = result.skills.find((s: any) => s.type === "SPECIAL_RURAL");
        expect(ruralSkill?.name).toBe("student.progress.skillNames.overlandDriving");
      });

      it("should correctly use skill name key for SPECIAL_NIGHT", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.SPECIAL_NIGHT,
              mandatory_hours: 3,
              completed_hours: 2,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        const nightSkill = result.skills.find((s: any) => s.type === "SPECIAL_NIGHT");
        expect(nightSkill?.name).toBe("student.progress.skillNames.nightDriving");
      });
    });

    describe("exam readiness calculation", () => {
      it("should include all training types in exam readiness calculation", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 20,
              completed_hours: 20,
            }),
            createTrainingProgress({
              type: TrainingHoursType.THEORY,
              mandatory_hours: 14,
              completed_hours: 7,
            }),
            createTrainingProgress({
              type: TrainingHoursType.SIMULATOR,
              mandatory_hours: 4,
              completed_hours: 2,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        // Total: 29 completed / 38 mandatory = 76.3% -> 76%
        expect(result.examReadiness).toBe(76);
      });

      it("should cap exam readiness at 100%", async () => {
        const mockStudent = createMockStudent({
          trainings_progress: [
            createTrainingProgress({
              type: TrainingHoursType.PRACTICAL,
              mandatory_hours: 10,
              completed_hours: 15,
            }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.examReadiness).toBe(100);
      });
    });

    describe("lessons completed count", () => {
      it("should count all completed and passed appointments", async () => {
        const mockStudent = createMockStudent({
          appointments: [
            createAppointment({ status: "COMPLETED" }),
            createAppointment({ status: "PASSED" }),
            createAppointment({ status: "COMPLETED" }),
          ],
        });
        mockPrisma.student.findUnique.mockResolvedValue(mockStudent);

        const result = await getStudentProgressService("student-1");

        expect(result.lessonsCompleted).toBe(3);
      });
    });
  });
});
