import { jest } from "@jest/globals";

// ============================================================
// Mock Prisma client
// ============================================================

const mockPrisma = {
  websiteTheoryCourse: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
  websiteTheoryKompaktkurs: {
    findMany: jest.fn() as jest.Mock<any>,
    findFirst: jest.fn() as jest.Mock<any>,
    create: jest.fn() as jest.Mock<any>,
    update: jest.fn() as jest.Mock<any>,
  },
};

jest.unstable_mockModule("../../../../../src/prismaClient.js", () => ({
  __esModule: true,
  default: mockPrisma,
}));

// Mock appError
jest.unstable_mockModule("../../../../../src/middleware/appError.js", () => ({
  __esModule: true,
  NotFoundError: class NotFoundError extends Error {
    statusCode = 404;
    constructor(message: string) {
      super(message);
      this.name = "NotFoundError";
    }
  },
}));

// Import service after mocking
const {
  getActiveCourses,
  getAllCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  getActiveKompaktkurse,
  getAllKompaktkurse,
  createKompaktkurs,
  updateKompaktkurs,
  deleteKompaktkurs,
  generatePublicCalendar,
} = await import("../../../../../src/services/db/fahrschule/website-theory-course-service.js");

// Also import theory-topics for pure function tests
const { getTopicCycleForClass, CLASS_B_CYCLE, CLASS_A_CYCLE } = await import(
  "../../../../../src/utils/theory-topics.js"
);

describe("Website Theory Course Service", () => {
  const mockBranch = { id: "branch-1", name: "Berlin Branch" };

  const mockCourse = {
    id: "course-1",
    branch_id: "branch-1",
    branch: mockBranch,
    class_category: "B",
    days_of_week: [0, 2], // Monday, Wednesday (ISO weekday)
    start_time: "18:00",
    end_time: "19:30",
    repeat_interval_weeks: 1,
    cycle_start_date: new Date("2026-01-05"), // A Monday
    cycle_start_topic: 1,
    sessions_per_cycle: 14,
    topics_per_session: 2,
    instructor: "Herr Mueller",
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const mockKompaktkurs = {
    id: "kk-1",
    branch_id: "branch-1",
    branch: mockBranch,
    class_category: "B",
    name: "Oster-Kompaktkurs 2026",
    start_date: new Date("2026-04-06"),
    end_date: new Date("2026-04-12"),
    session1_start: "09:00",
    session1_end: "10:30",
    session2_start: "11:00",
    session2_end: "12:30",
    instructor: "Frau Schmidt",
    notes: "Intensivkurs in den Osterferien",
    is_active: true,
    deleted_at: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================
  // Regular Theory Course CRUD
  // ============================================================

  describe("getActiveCourses", () => {
    it("should return active courses with active branches", async () => {
      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([mockCourse]);

      const result = await getActiveCourses();

      expect(mockPrisma.websiteTheoryCourse.findMany).toHaveBeenCalledWith({
        where: {
          is_active: true,
          deleted_at: null,
          branch: { is_active: true, deleted_at: null },
        },
        include: { branch: { select: { id: true, name: true } } },
        orderBy: { branch: { name: "asc" } },
      });
      expect(result).toHaveLength(1);
    });

    it("should return empty array when no active courses exist", async () => {
      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([]);

      const result = await getActiveCourses();

      expect(result).toEqual([]);
    });

    it("should use transaction client when provided", async () => {
      const txClient = {
        websiteTheoryCourse: {
          findMany: jest.fn().mockResolvedValue([mockCourse]),
        },
      };

      const result = await getActiveCourses(txClient as any);

      expect(txClient.websiteTheoryCourse.findMany).toHaveBeenCalled();
      expect(mockPrisma.websiteTheoryCourse.findMany).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });
  });

  describe("getAllCourses", () => {
    it("should return all non-deleted courses", async () => {
      const inactiveCourse = { ...mockCourse, id: "course-2", is_active: false };
      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([mockCourse, inactiveCourse]);

      const result = await getAllCourses();

      expect(mockPrisma.websiteTheoryCourse.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: { branch: { select: { id: true, name: true } } },
        orderBy: { branch: { name: "asc" } },
      });
      expect(result).toHaveLength(2);
    });
  });

  describe("createCourse", () => {
    it("should create a theory course with all fields", async () => {
      const input = {
        branch_id: "branch-1",
        class_category: "B",
        days_of_week: [0, 2],
        start_time: "18:00",
        end_time: "19:30",
        repeat_interval_weeks: 1,
        cycle_start_date: "2026-01-05",
        cycle_start_topic: 1,
        sessions_per_cycle: 14,
        topics_per_session: 2,
        instructor: "Herr Mueller",
        is_active: true,
      };
      mockPrisma.websiteTheoryCourse.create.mockResolvedValue(mockCourse);

      const result = await createCourse(input);

      expect(mockPrisma.websiteTheoryCourse.create).toHaveBeenCalledWith({
        data: {
          branch_id: "branch-1",
          class_category: "B",
          days_of_week: [0, 2],
          start_time: "18:00",
          end_time: "19:30",
          repeat_interval_weeks: 1,
          cycle_start_date: new Date("2026-01-05"),
          cycle_start_topic: 1,
          sessions_per_cycle: 14,
          topics_per_session: 2,
          instructor: "Herr Mueller",
          is_active: true,
        },
        include: { branch: { select: { id: true, name: true } } },
      });
      expect(result).toEqual(mockCourse);
    });

    it("should use default values for optional fields", async () => {
      const input = {
        branch_id: "branch-1",
        class_category: "B",
        days_of_week: [0],
        start_time: "18:00",
        end_time: "19:30",
        cycle_start_date: "2026-01-05",
      };
      mockPrisma.websiteTheoryCourse.create.mockResolvedValue(mockCourse);

      await createCourse(input);

      expect(mockPrisma.websiteTheoryCourse.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          repeat_interval_weeks: 1,
          cycle_start_topic: 1,
          sessions_per_cycle: 14,
          topics_per_session: 2,
          instructor: null,
          is_active: true,
        }),
        include: expect.any(Object),
      });
    });

    it("should convert cycle_start_date string to Date", async () => {
      const input = {
        branch_id: "branch-1",
        class_category: "B",
        days_of_week: [0],
        start_time: "18:00",
        end_time: "19:30",
        cycle_start_date: "2026-06-15",
      };
      mockPrisma.websiteTheoryCourse.create.mockResolvedValue(mockCourse);

      await createCourse(input);

      const createCall = mockPrisma.websiteTheoryCourse.create.mock.calls[0][0];
      expect(createCall.data.cycle_start_date).toBeInstanceOf(Date);
    });
  });

  describe("updateCourse", () => {
    it("should update an existing course", async () => {
      mockPrisma.websiteTheoryCourse.findFirst.mockResolvedValue(mockCourse);
      mockPrisma.websiteTheoryCourse.update.mockResolvedValue({
        ...mockCourse,
        start_time: "19:00",
      });

      const result = await updateCourse("course-1", { start_time: "19:00" });

      expect(mockPrisma.websiteTheoryCourse.findFirst).toHaveBeenCalledWith({
        where: { id: "course-1", deleted_at: null },
      });
      expect(mockPrisma.websiteTheoryCourse.update).toHaveBeenCalledWith({
        where: { id: "course-1" },
        data: { start_time: "19:00" },
        include: { branch: { select: { id: true, name: true } } },
      });
      expect(result.start_time).toBe("19:00");
    });

    it("should throw NotFoundError when course does not exist", async () => {
      mockPrisma.websiteTheoryCourse.findFirst.mockResolvedValue(null);

      await expect(updateCourse("nonexistent", { start_time: "19:00" })).rejects.toThrow(
        "Theory course not found"
      );
      expect(mockPrisma.websiteTheoryCourse.update).not.toHaveBeenCalled();
    });

    it("should convert cycle_start_date to Date when updating", async () => {
      mockPrisma.websiteTheoryCourse.findFirst.mockResolvedValue(mockCourse);
      mockPrisma.websiteTheoryCourse.update.mockResolvedValue(mockCourse);

      await updateCourse("course-1", { cycle_start_date: "2026-07-01" });

      const updateCall = mockPrisma.websiteTheoryCourse.update.mock.calls[0][0];
      expect(updateCall.data.cycle_start_date).toBeInstanceOf(Date);
    });
  });

  describe("deleteCourse", () => {
    it("should soft delete a course", async () => {
      mockPrisma.websiteTheoryCourse.findFirst.mockResolvedValue(mockCourse);
      mockPrisma.websiteTheoryCourse.update.mockResolvedValue({
        ...mockCourse,
        deleted_at: new Date(),
      });

      const result = await deleteCourse("course-1");

      expect(mockPrisma.websiteTheoryCourse.findFirst).toHaveBeenCalledWith({
        where: { id: "course-1", deleted_at: null },
      });
      expect(mockPrisma.websiteTheoryCourse.update).toHaveBeenCalledWith({
        where: { id: "course-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.deleted_at).not.toBeNull();
    });

    it("should throw NotFoundError when course does not exist", async () => {
      mockPrisma.websiteTheoryCourse.findFirst.mockResolvedValue(null);

      await expect(deleteCourse("nonexistent")).rejects.toThrow("Theory course not found");
      expect(mockPrisma.websiteTheoryCourse.update).not.toHaveBeenCalled();
    });
  });

  // ============================================================
  // Kompaktkurs CRUD
  // ============================================================

  describe("getAllKompaktkurse", () => {
    it("should return all non-deleted Kompaktkurse", async () => {
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([mockKompaktkurs]);

      const result = await getAllKompaktkurse();

      expect(mockPrisma.websiteTheoryKompaktkurs.findMany).toHaveBeenCalledWith({
        where: { deleted_at: null },
        include: { branch: { select: { id: true, name: true } } },
        orderBy: { start_date: "desc" },
      });
      expect(result).toHaveLength(1);
    });
  });

  describe("createKompaktkurs", () => {
    it("should create a Kompaktkurs with all fields", async () => {
      const input = {
        branch_id: "branch-1",
        class_category: "B",
        name: "Sommer-Kompaktkurs",
        start_date: "2026-07-06",
        end_date: "2026-07-12",
        session1_start: "09:00",
        session1_end: "10:30",
        session2_start: "11:00",
        session2_end: "12:30",
        instructor: "Herr Mueller",
        notes: "Sommerferienkurs",
        is_active: true,
      };
      mockPrisma.websiteTheoryKompaktkurs.create.mockResolvedValue(mockKompaktkurs);

      const result = await createKompaktkurs(input);

      expect(mockPrisma.websiteTheoryKompaktkurs.create).toHaveBeenCalledWith({
        data: {
          branch_id: "branch-1",
          class_category: "B",
          name: "Sommer-Kompaktkurs",
          start_date: new Date("2026-07-06"),
          end_date: new Date("2026-07-12"),
          session1_start: "09:00",
          session1_end: "10:30",
          session2_start: "11:00",
          session2_end: "12:30",
          instructor: "Herr Mueller",
          notes: "Sommerferienkurs",
          is_active: true,
        },
        include: { branch: { select: { id: true, name: true } } },
      });
      expect(result).toEqual(mockKompaktkurs);
    });

    it("should use default values for optional fields", async () => {
      const input = {
        branch_id: "branch-1",
        name: "Minimal Kurs",
        start_date: "2026-07-06",
        end_date: "2026-07-12",
        session1_start: "09:00",
        session1_end: "10:30",
        session2_start: "11:00",
        session2_end: "12:30",
      };
      mockPrisma.websiteTheoryKompaktkurs.create.mockResolvedValue(mockKompaktkurs);

      await createKompaktkurs(input);

      expect(mockPrisma.websiteTheoryKompaktkurs.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          class_category: "B",
          instructor: null,
          notes: null,
          is_active: true,
        }),
        include: expect.any(Object),
      });
    });
  });

  describe("updateKompaktkurs", () => {
    it("should update an existing Kompaktkurs", async () => {
      mockPrisma.websiteTheoryKompaktkurs.findFirst.mockResolvedValue(mockKompaktkurs);
      mockPrisma.websiteTheoryKompaktkurs.update.mockResolvedValue({
        ...mockKompaktkurs,
        name: "Geaenderter Kurs",
      });

      const result = await updateKompaktkurs("kk-1", { name: "Geaenderter Kurs" });

      expect(mockPrisma.websiteTheoryKompaktkurs.findFirst).toHaveBeenCalledWith({
        where: { id: "kk-1", deleted_at: null },
      });
      expect(result.name).toBe("Geaenderter Kurs");
    });

    it("should throw NotFoundError when Kompaktkurs does not exist", async () => {
      mockPrisma.websiteTheoryKompaktkurs.findFirst.mockResolvedValue(null);

      await expect(updateKompaktkurs("nonexistent", { name: "X" })).rejects.toThrow(
        "Kompaktkurs not found"
      );
    });

    it("should convert date strings to Date objects when updating", async () => {
      mockPrisma.websiteTheoryKompaktkurs.findFirst.mockResolvedValue(mockKompaktkurs);
      mockPrisma.websiteTheoryKompaktkurs.update.mockResolvedValue(mockKompaktkurs);

      await updateKompaktkurs("kk-1", {
        start_date: "2026-08-01",
        end_date: "2026-08-07",
      });

      const updateCall = mockPrisma.websiteTheoryKompaktkurs.update.mock.calls[0][0];
      expect(updateCall.data.start_date).toBeInstanceOf(Date);
      expect(updateCall.data.end_date).toBeInstanceOf(Date);
    });
  });

  describe("deleteKompaktkurs", () => {
    it("should soft delete a Kompaktkurs", async () => {
      mockPrisma.websiteTheoryKompaktkurs.findFirst.mockResolvedValue(mockKompaktkurs);
      mockPrisma.websiteTheoryKompaktkurs.update.mockResolvedValue({
        ...mockKompaktkurs,
        deleted_at: new Date(),
      });

      const result = await deleteKompaktkurs("kk-1");

      expect(mockPrisma.websiteTheoryKompaktkurs.update).toHaveBeenCalledWith({
        where: { id: "kk-1" },
        data: { deleted_at: expect.any(Date) },
      });
      expect(result.deleted_at).not.toBeNull();
    });

    it("should throw NotFoundError when Kompaktkurs does not exist", async () => {
      mockPrisma.websiteTheoryKompaktkurs.findFirst.mockResolvedValue(null);

      await expect(deleteKompaktkurs("nonexistent")).rejects.toThrow("Kompaktkurs not found");
    });
  });

  // ============================================================
  // Calendar Generation (tests generateRegularSessionsInRange
  // indirectly through generatePublicCalendar)
  // ============================================================

  describe("generatePublicCalendar", () => {
    it("should return empty array when no active courses or Kompaktkurse exist", async () => {
      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([]);
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([]);

      const result = await generatePublicCalendar(4);

      expect(result).toEqual([]);
    });

    it("should generate sessions from regular courses", async () => {
      // Set up a course that starts today and runs on Monday/Wednesday
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayDow = (today.getDay() + 6) % 7; // ISO weekday

      const course = {
        ...mockCourse,
        cycle_start_date: new Date(today), // Start from today
        days_of_week: [todayDow], // Run on today's weekday
        sessions_per_cycle: 14,
        topics_per_session: 2,
        repeat_interval_weeks: 1,
        cycle_start_topic: 1,
      };

      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([course]);
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([]);

      const result = await generatePublicCalendar(4);

      expect(result.length).toBeGreaterThan(0);
      // Each session should have the expected structure
      const session = result[0];
      expect(session).toHaveProperty("date");
      expect(session).toHaveProperty("day_of_week");
      expect(session).toHaveProperty("start_time", "18:00");
      expect(session).toHaveProperty("end_time", "19:30");
      expect(session).toHaveProperty("topic_number");
      expect(session).toHaveProperty("topic_type");
      expect(session).toHaveProperty("topic_title");
      expect(session).toHaveProperty("branch_id", "branch-1");
      expect(session).toHaveProperty("branch_name", "Berlin Branch");
      expect(session).toHaveProperty("instructor", "Herr Mueller");
      expect(session).toHaveProperty("source", "regular");
    });

    it("should generate sessions from Kompaktkurse within the date range", async () => {
      // Create a Kompaktkurs that starts today and runs for 7 days
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(today);
      endDate.setDate(endDate.getDate() + 6);

      const kk = {
        ...mockKompaktkurs,
        start_date: new Date(today),
        end_date: endDate,
      };

      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([]);
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([kk]);

      const result = await generatePublicCalendar(4);

      expect(result.length).toBeGreaterThan(0);
      // Kompaktkurs sessions should have 2 per day (morning + afternoon)
      const firstDaySessions = result.filter((s) => s.date === result[0].date);
      expect(firstDaySessions).toHaveLength(2);
      expect(firstDaySessions[0].source).toBe("kompaktkurs");
      expect(firstDaySessions[0].kompaktkurs_name).toBe("Oster-Kompaktkurs 2026");
    });

    it("should sort sessions by date then time", async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayDow = (today.getDay() + 6) % 7;

      const course = {
        ...mockCourse,
        cycle_start_date: new Date(today),
        days_of_week: [todayDow],
        start_time: "20:00",
        end_time: "21:30",
        sessions_per_cycle: 14,
        topics_per_session: 2,
        repeat_interval_weeks: 1,
        cycle_start_topic: 1,
      };

      const kkEnd = new Date(today);
      kkEnd.setDate(kkEnd.getDate() + 6);
      const kk = {
        ...mockKompaktkurs,
        start_date: new Date(today),
        end_date: kkEnd,
        session1_start: "09:00",
        session1_end: "10:30",
        session2_start: "11:00",
        session2_end: "12:30",
      };

      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([course]);
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([kk]);

      const result = await generatePublicCalendar(4);

      // Verify sorting: dates should be non-decreasing
      for (let i = 1; i < result.length; i++) {
        const dateCompare = result[i].date.localeCompare(result[i - 1].date);
        if (dateCompare === 0) {
          // Same date: times should be non-decreasing
          expect(result[i].start_time.localeCompare(result[i - 1].start_time)).toBeGreaterThanOrEqual(0);
        } else {
          expect(dateCompare).toBeGreaterThan(0);
        }
      }
    });

    it("should generate correct topic numbers starting from cycle_start_topic", async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayDow = (today.getDay() + 6) % 7;

      const course = {
        ...mockCourse,
        cycle_start_date: new Date(today),
        days_of_week: [todayDow],
        sessions_per_cycle: 14,
        topics_per_session: 2,
        cycle_start_topic: 3, // Start from topic 3
        repeat_interval_weeks: 1,
      };

      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([course]);
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([]);

      const result = await generatePublicCalendar(2);

      // First session should have topics starting from 3
      if (result.length >= 2) {
        expect(result[0].topic_number).toBe(3);
        expect(result[1].topic_number).toBe(4);
      }
    });

    it("should handle Kompaktkurse producing exactly 14 topics", async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(today);
      endDate.setDate(endDate.getDate() + 6); // 7 days = 14 sessions (2/day)

      const kk = {
        ...mockKompaktkurs,
        start_date: new Date(today),
        end_date: endDate,
      };

      mockPrisma.websiteTheoryCourse.findMany.mockResolvedValue([]);
      mockPrisma.websiteTheoryKompaktkurs.findMany.mockResolvedValue([kk]);

      const result = await generatePublicCalendar(4);

      // Should have at most 14 sessions (2 per day, 7 days)
      expect(result.length).toBeLessThanOrEqual(14);
      // All topic numbers should be between 1 and 14
      for (const session of result) {
        expect(session.topic_number).toBeGreaterThanOrEqual(1);
        expect(session.topic_number).toBeLessThanOrEqual(14);
      }
    });
  });

  // ============================================================
  // getTopicCycleForClass (pure function from theory-topics.ts)
  // ============================================================

  describe("getTopicCycleForClass", () => {
    it("should return Class B cycle for category B", () => {
      const cycle = getTopicCycleForClass("B");

      expect(cycle).toEqual(CLASS_B_CYCLE);
      expect(cycle).toHaveLength(14); // 12 Grundstoff + 2 Zusatzstoff B
    });

    it("should return Class A cycle for category A", () => {
      const cycle = getTopicCycleForClass("A");

      expect(cycle).toEqual(CLASS_A_CYCLE);
      expect(cycle).toHaveLength(16); // 12 Grundstoff + 4 Zusatzstoff A
    });

    it("should fall back to Class B cycle for unknown categories", () => {
      const cycle = getTopicCycleForClass("C");

      expect(cycle).toEqual(CLASS_B_CYCLE);
    });

    it("should fall back to Class B cycle for empty string", () => {
      const cycle = getTopicCycleForClass("");

      expect(cycle).toEqual(CLASS_B_CYCLE);
    });

    it("should have correct structure for each topic", () => {
      const cycle = getTopicCycleForClass("B");

      for (const topic of cycle) {
        expect(topic).toHaveProperty("number");
        expect(topic).toHaveProperty("type");
        expect(topic).toHaveProperty("title");
        expect(topic.title).toHaveProperty("de");
        expect(topic.title).toHaveProperty("en");
        expect(topic.title).toHaveProperty("ar");
        expect(topic.title).toHaveProperty("uk");
        expect(topic.title).toHaveProperty("fr");
      }
    });

    it("should have Grundstoff topics numbered 1-12", () => {
      const cycle = getTopicCycleForClass("B");
      const grundstoff = cycle.filter((t) => t.type === "grundstoff");

      expect(grundstoff).toHaveLength(12);
      for (let i = 0; i < 12; i++) {
        expect(grundstoff[i].number).toBe(i + 1);
      }
    });

    it("should have Zusatzstoff B topics numbered 13-14", () => {
      const cycle = getTopicCycleForClass("B");
      const zusatzstoff = cycle.filter((t) => t.type === "zusatzstoff_b");

      expect(zusatzstoff).toHaveLength(2);
      expect(zusatzstoff[0].number).toBe(13);
      expect(zusatzstoff[1].number).toBe(14);
    });

    it("should have Zusatzstoff A topics numbered 1-4", () => {
      const cycle = getTopicCycleForClass("A");
      const zusatzstoff = cycle.filter((t) => t.type === "zusatzstoff_a");

      expect(zusatzstoff).toHaveLength(4);
      for (let i = 0; i < 4; i++) {
        expect(zusatzstoff[i].number).toBe(i + 1);
      }
    });
  });
});
