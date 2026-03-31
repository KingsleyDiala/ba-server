import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";
import { getTopicCycleForClass } from "@/utils/theory-topics.js";

// ============================================================
// Types
// ============================================================

const courseInclude: Prisma.WebsiteTheoryCourseInclude = {
  branch: { select: { id: true, name: true } },
};

const kompaktkursInclude: Prisma.WebsiteTheoryKompaktkursInclude = {
  branch: { select: { id: true, name: true } },
};

export type CreateTheoryCourseData = {
  branch_id: string;
  class_category: string;
  days_of_week: number[];
  start_time: string;
  end_time: string;
  repeat_interval_weeks?: number;
  cycle_start_date: string; // ISO date string
  cycle_start_topic?: number;
  sessions_per_cycle?: number;
  topics_per_session?: number;
  instructor?: string | null;
  is_active?: boolean;
};

export type UpdateTheoryCourseData = Partial<CreateTheoryCourseData>;

export type CreateKompaktkursData = {
  branch_id: string;
  class_category?: string;
  name: string;
  start_date: string;
  end_date: string;
  session1_start: string;
  session1_end: string;
  session2_start: string;
  session2_end: string;
  instructor?: string | null;
  notes?: string | null;
  is_active?: boolean;
};

export type UpdateKompaktkursData = Partial<CreateKompaktkursData>;

/** A single generated theory session for the public calendar */
export type TheorySession = {
  date: string; // "2026-04-01"
  day_of_week: number; // 0-6
  start_time: string;
  end_time: string;
  topic_number: number;
  topic_type: string;
  topic_title: Record<string, string>; // { de, en, ar, uk, fr }
  branch_id: string;
  branch_name: string;
  instructor: string | null;
  source: "regular" | "kompaktkurs";
  kompaktkurs_name?: string;
};

// ============================================================
// Regular Theory Courses — CRUD
// ============================================================

async function getActiveCourses(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.websiteTheoryCourse.findMany({
    where: { is_active: true, deleted_at: null, branch: { is_active: true, deleted_at: null } },
    include: courseInclude,
    orderBy: { branch: { name: "asc" } },
  });
}

async function getAllCourses(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.websiteTheoryCourse.findMany({
    where: { deleted_at: null },
    include: courseInclude,
    orderBy: { branch: { name: "asc" } },
  });
}

async function createCourse(data: CreateTheoryCourseData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.websiteTheoryCourse.create({
    data: {
      branch_id: data.branch_id,
      class_category: data.class_category,
      days_of_week: data.days_of_week,
      start_time: data.start_time,
      end_time: data.end_time,
      repeat_interval_weeks: data.repeat_interval_weeks ?? 1,
      cycle_start_date: new Date(data.cycle_start_date),
      cycle_start_topic: data.cycle_start_topic ?? 1,
      sessions_per_cycle: data.sessions_per_cycle ?? 14,
      topics_per_session: data.topics_per_session ?? 2,
      instructor: data.instructor ?? null,
      is_active: data.is_active ?? true,
    },
    include: courseInclude,
  });
}

async function updateCourse(
  id: string,
  data: UpdateTheoryCourseData,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  const existing = await client.websiteTheoryCourse.findFirst({ where: { id, deleted_at: null } });
  if (!existing) throw new NotFoundError("Theory course not found");

  const updateData: Record<string, unknown> = { ...data };
  if (data.cycle_start_date) {
    updateData.cycle_start_date = new Date(data.cycle_start_date);
  }

  return client.websiteTheoryCourse.update({
    where: { id },
    data: updateData,
    include: courseInclude,
  });
}

async function deleteCourse(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  const existing = await client.websiteTheoryCourse.findFirst({ where: { id, deleted_at: null } });
  if (!existing) throw new NotFoundError("Theory course not found");
  return client.websiteTheoryCourse.update({ where: { id }, data: { deleted_at: new Date() } });
}

// ============================================================
// Kompaktkurse — CRUD
// ============================================================

async function getActiveKompaktkurse(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return client.websiteTheoryKompaktkurs.findMany({
    where: {
      is_active: true,
      deleted_at: null,
      end_date: { gte: today }, // Only future/ongoing courses
      branch: { is_active: true, deleted_at: null },
    },
    include: kompaktkursInclude,
    orderBy: { start_date: "asc" },
  });
}

async function getAllKompaktkurse(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.websiteTheoryKompaktkurs.findMany({
    where: { deleted_at: null },
    include: kompaktkursInclude,
    orderBy: { start_date: "desc" },
  });
}

async function createKompaktkurs(data: CreateKompaktkursData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.websiteTheoryKompaktkurs.create({
    data: {
      branch_id: data.branch_id,
      class_category: data.class_category ?? "B",
      name: data.name,
      start_date: new Date(data.start_date),
      end_date: new Date(data.end_date),
      session1_start: data.session1_start,
      session1_end: data.session1_end,
      session2_start: data.session2_start,
      session2_end: data.session2_end,
      instructor: data.instructor ?? null,
      notes: data.notes ?? null,
      is_active: data.is_active ?? true,
    },
    include: kompaktkursInclude,
  });
}

async function updateKompaktkurs(
  id: string,
  data: UpdateKompaktkursData,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  const existing = await client.websiteTheoryKompaktkurs.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) throw new NotFoundError("Kompaktkurs not found");

  const updateData: Record<string, unknown> = { ...data };
  if (data.start_date) updateData.start_date = new Date(data.start_date);
  if (data.end_date) updateData.end_date = new Date(data.end_date);

  return client.websiteTheoryKompaktkurs.update({
    where: { id },
    data: updateData,
    include: kompaktkursInclude,
  });
}

async function deleteKompaktkurs(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  const existing = await client.websiteTheoryKompaktkurs.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) throw new NotFoundError("Kompaktkurs not found");
  return client.websiteTheoryKompaktkurs.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

// ============================================================
// Calendar Generation — auto-computes sessions from config
// ============================================================

/**
 * Generate upcoming theory sessions for the next `weeks` weeks
 * from all active regular courses + kompaktkurse.
 */
async function generatePublicCalendar(weeks: number = 4): Promise<TheorySession[]> {
  const [courses, kompaktkurse] = await Promise.all([getActiveCourses(), getActiveKompaktkurse()]);

  const sessions: TheorySession[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endDate = new Date(today);
  endDate.setDate(endDate.getDate() + weeks * 7);

  // Generate sessions from regular courses
  for (const course of courses) {
    const generated = generateRegularSessionsInRange(course, today, endDate);
    sessions.push(...generated);
  }

  // Generate sessions from Kompaktkurse
  for (const kk of kompaktkurse) {
    const kkStart = new Date(kk.start_date);
    kkStart.setHours(0, 0, 0, 0);
    const kkEnd = new Date(kk.end_date);
    kkEnd.setHours(0, 0, 0, 0);

    let topicNum = 1;
    const current = new Date(kkStart);

    while (current <= kkEnd && topicNum <= 14) {
      if (current >= today) {
        // Session 1 (morning)
        const topic1 = getTopicCycleForClass("B")[topicNum - 1];
        if (topic1) {
          sessions.push({
            date: formatDate(current),
            day_of_week: (current.getDay() + 6) % 7,
            start_time: kk.session1_start,
            end_time: kk.session1_end,
            topic_number: topicNum,
            topic_type: topic1.type,
            topic_title: { ...topic1.title },
            branch_id: kk.branch_id,
            branch_name: kk.branch.name,
            instructor: kk.instructor,
            source: "kompaktkurs",
            kompaktkurs_name: kk.name,
          });
        }
        topicNum++;

        // Session 2 (afternoon)
        if (topicNum <= 14) {
          const topic2 = getTopicCycleForClass("B")[topicNum - 1];
          if (topic2) {
            sessions.push({
              date: formatDate(current),
              day_of_week: (current.getDay() + 6) % 7,
              start_time: kk.session2_start,
              end_time: kk.session2_end,
              topic_number: topicNum,
              topic_type: topic2.type,
              topic_title: { ...topic2.title },
              branch_id: kk.branch_id,
              branch_name: kk.branch.name,
              instructor: kk.instructor,
              source: "kompaktkurs",
              kompaktkurs_name: kk.name,
            });
          }
          topicNum++;
        }
      } else {
        topicNum += 2; // Skip past dates but count topics
      }

      current.setDate(current.getDate() + 1);
    }
  }

  // Sort by date, then time
  sessions.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.start_time.localeCompare(b.start_time);
  });

  return sessions;
}

// ============================================================
// Helpers
// ============================================================

/**
 * Generate theory sessions for a regular course within a date range.
 *
 * The model: a course runs one full cycle continuously (all session-days
 * needed to cover sessions_per_cycle topics). After the cycle ends,
 * there's a gap of repeat_interval_weeks weeks, then the next cycle starts
 * on the first matching weekday after the gap.
 *
 * If repeat_interval_weeks is 0 or 1, there's no gap — the next cycle
 * starts immediately after the previous one ends.
 */
function generateRegularSessionsInRange(
  course: Awaited<ReturnType<typeof getActiveCourses>>[number],
  rangeStart: Date,
  rangeEnd: Date
): TheorySession[] {
  const cycleStart = new Date(course.cycle_start_date);
  cycleStart.setHours(0, 0, 0, 0);
  const daysOfWeek = course.days_of_week;
  const totalTopics = course.sessions_per_cycle;
  const startTopic = course.cycle_start_topic;
  const topicsPerSession = course.topics_per_session ?? 2;
  const repeatGapWeeks = course.repeat_interval_weeks ?? 1;
  const topicCycle = getTopicCycleForClass(course.class_category ?? "B");
  const sessionDaysPerCycle = Math.ceil(totalTopics / topicsPerSession);

  const results: TheorySession[] = [];

  // Walk forward from cycleStart generating cycles until we pass rangeEnd
  let currentCycleStart = new Date(cycleStart);
  const maxDate = new Date(rangeEnd);
  maxDate.setFullYear(maxDate.getFullYear() + 1); // Safety limit

  while (currentCycleStart <= maxDate) {
    // Generate one cycle: walk day-by-day from currentCycleStart,
    // collecting session-days until we have enough for one full cycle
    let sessionDayCount = 0;
    const walker = new Date(currentCycleStart);
    let lastSessionDate = new Date(currentCycleStart);

    while (sessionDayCount < sessionDaysPerCycle) {
      const dayOfWeek = (walker.getDay() + 6) % 7;

      if (daysOfWeek.includes(dayOfWeek)) {
        lastSessionDate = new Date(walker);

        // Only emit if this day falls within the requested range
        if (walker >= rangeStart && walker <= rangeEnd) {
          const baseOffset = sessionDayCount * topicsPerSession;
          for (let t = 0; t < topicsPerSession; t++) {
            const topicIndex = (startTopic - 1 + baseOffset + t) % totalTopics;
            const topicNumber = topicIndex + 1;
            const topic = topicCycle[topicIndex] ?? topicCycle[topicIndex % topicCycle.length];
            if (topic) {
              results.push({
                date: formatDate(walker),
                day_of_week: dayOfWeek,
                start_time: course.start_time,
                end_time: course.end_time,
                topic_number: topicNumber,
                topic_type: topic.type,
                topic_title: { ...topic.title },
                branch_id: course.branch_id,
                branch_name: course.branch.name,
                instructor: course.instructor,
                source: "regular",
              });
            }
          }
        }

        sessionDayCount++;
      }

      walker.setDate(walker.getDate() + 1);

      // Safety: don't walk more than 2 years from cycle start
      if (walker > maxDate) break;
    }

    // If no gap (interval <= 1), next cycle starts the very next matching day
    if (repeatGapWeeks <= 1) {
      // Next cycle starts from the day after the last session
      currentCycleStart = new Date(lastSessionDate);
      currentCycleStart.setDate(currentCycleStart.getDate() + 1);
    } else {
      // Gap: next cycle starts repeat_interval_weeks weeks after the last session date
      currentCycleStart = new Date(lastSessionDate);
      currentCycleStart.setDate(currentCycleStart.getDate() + repeatGapWeeks * 7);
    }

    // If next cycle starts after range, we're done
    if (currentCycleStart > rangeEnd) break;
  }

  return results;
}

/** Format date as YYYY-MM-DD using local timezone (avoids UTC shift near DST boundaries) */
function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ============================================================
// Public Course Listing — for course cards on the website
// ============================================================

export type PublicCourseInfo = {
  id: string;
  type: "regular" | "kompaktkurs";
  branch_id: string;
  branch_name: string;
  class_category: string;
  days_of_week: number[];
  start_time: string;
  end_time: string;
  repeat_interval_weeks: number;
  sessions_per_cycle: number;
  topics_per_session: number;
  instructor: string | null;
  /** The next upcoming session date (YYYY-MM-DD) or null if none upcoming */
  next_session_date: string | null;
  /** Topic number(s) for the next session */
  next_topics: number[];
  /** Kompaktkurs-specific fields */
  name?: string;
  start_date?: string;
  end_date?: string;
  notes?: string | null;
};

/**
 * Get all active theory courses with their next upcoming session info.
 * Used for the public website course cards.
 */
async function getPublicCourseList(): Promise<PublicCourseInfo[]> {
  const [courses, kompaktkurse] = await Promise.all([getActiveCourses(), getActiveKompaktkurse()]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const result: PublicCourseInfo[] = [];

  // Regular courses
  for (const course of courses) {
    const repeatWeeks = course.repeat_interval_weeks ?? 1;
    const topicsPerSession = course.topics_per_session ?? 2;
    const totalTopics = course.sessions_per_cycle;

    // Generate a small window of sessions to find the next upcoming one
    const searchEnd = new Date(today);
    searchEnd.setDate(searchEnd.getDate() + (repeatWeeks + 2) * 7 + 60);
    const upcoming = generateRegularSessionsInRange(course, today, searchEnd);

    // First session is the next upcoming one; grab topics for that day
    const nextDate = upcoming[0]?.date ?? null;
    const nextTopics = nextDate
      ? upcoming.filter(s => s.date === nextDate).map(s => s.topic_number)
      : [];

    result.push({
      id: course.id,
      type: "regular",
      branch_id: course.branch_id,
      branch_name: course.branch.name,
      class_category: course.class_category ?? "B",
      days_of_week: course.days_of_week,
      start_time: course.start_time,
      end_time: course.end_time,
      repeat_interval_weeks: repeatWeeks,
      sessions_per_cycle: totalTopics,
      topics_per_session: topicsPerSession,
      instructor: course.instructor,
      next_session_date: nextDate,
      next_topics: nextTopics,
    });
  }

  // Kompaktkurse — skip courses that have already ended
  for (const kk of kompaktkurse) {
    const kkStart = new Date(kk.start_date);
    kkStart.setHours(0, 0, 0, 0);
    const kkEnd = new Date(kk.end_date);
    kkEnd.setHours(0, 0, 0, 0);

    // Skip Kompaktkurse that have already ended
    if (kkEnd < today) continue;

    // Find next session date (first day >= today within the range)
    let nextDate: string | null = null;
    const nextTopics: number[] = [];
    const current = new Date(kkStart < today ? today : kkStart);
    if (current <= kkEnd) {
      nextDate = formatDate(current);
      // Kompaktkurse do 2 topics per day
      const daysSinceStart = Math.floor((current.getTime() - kkStart.getTime()) / 86400000);
      const topicNum = daysSinceStart * 2 + 1;
      if (topicNum <= 14) nextTopics.push(topicNum);
      if (topicNum + 1 <= 14) nextTopics.push(topicNum + 1);
    }

    result.push({
      id: kk.id,
      type: "kompaktkurs",
      branch_id: kk.branch_id,
      branch_name: kk.branch.name,
      class_category: "B",
      days_of_week: [],
      start_time: kk.session1_start,
      end_time: kk.session2_end,
      repeat_interval_weeks: 0,
      sessions_per_cycle: 14,
      topics_per_session: 2,
      instructor: kk.instructor,
      next_session_date: nextDate,
      next_topics: nextTopics,
      name: kk.name,
      start_date: formatDate(kkStart),
      end_date: formatDate(kkEnd),
      notes: kk.notes,
    });
  }

  return result;
}

// ============================================================
// Single Course Full Schedule — for the course detail page
// ============================================================

/**
 * Generate the full schedule for a single course.
 * Returns one complete cycle of sessions (all topics from 1 to sessions_per_cycle),
 * plus optionally the next cycle if `includNextCycle` is true.
 */
async function generateCourseSchedule(
  courseId: string,
  includeNextCycle: boolean = false
): Promise<{ course: PublicCourseInfo; sessions: TheorySession[] }> {
  // Try regular course first
  const course = await prisma.websiteTheoryCourse.findFirst({
    where: { id: courseId, deleted_at: null, is_active: true },
    include: courseInclude,
  });

  if (course) {
    return generateRegularCourseSchedule(course, includeNextCycle);
  }

  // Try kompaktkurs
  const kk = await prisma.websiteTheoryKompaktkurs.findFirst({
    where: { id: courseId, deleted_at: null, is_active: true },
    include: kompaktkursInclude,
  });

  if (kk) {
    return generateKompaktkursSchedule(kk);
  }

  throw new NotFoundError("Theory course not found");
}

function generateRegularCourseSchedule(
  course: Awaited<ReturnType<typeof getActiveCourses>>[number],
  includeNextCycle: boolean
): { course: PublicCourseInfo; sessions: TheorySession[] } {
  const repeatWeeks = course.repeat_interval_weeks ?? 1;
  const topicsPerSession = course.topics_per_session ?? 2;
  const totalTopics = course.sessions_per_cycle;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Generate far enough into the future to capture 1 or 2 full cycles
  const sessionDaysPerCycle = Math.ceil(totalTopics / topicsPerSession);
  const daysPerWeek = course.days_of_week.length || 1;
  const weeksPerCycle = Math.ceil(sessionDaysPerCycle / daysPerWeek);
  const totalWeeksNeeded = includeNextCycle
    ? (weeksPerCycle + repeatWeeks) * 2 + 4
    : weeksPerCycle + repeatWeeks + 4;

  const rangeEnd = new Date(today);
  rangeEnd.setDate(rangeEnd.getDate() + totalWeeksNeeded * 7);

  const sessions = generateRegularSessionsInRange(course, today, rangeEnd);

  // If not including next cycle, limit to one cycle's worth of sessions
  const maxTopics = includeNextCycle ? totalTopics * 2 : totalTopics;
  const limitedSessions = sessions.slice(0, maxTopics);

  const courseInfo: PublicCourseInfo = {
    id: course.id,
    type: "regular",
    branch_id: course.branch_id,
    branch_name: course.branch.name,
    class_category: course.class_category ?? "B",
    days_of_week: course.days_of_week,
    start_time: course.start_time,
    end_time: course.end_time,
    repeat_interval_weeks: repeatWeeks,
    sessions_per_cycle: totalTopics,
    topics_per_session: topicsPerSession,
    instructor: course.instructor,
    next_session_date: limitedSessions[0]?.date ?? null,
    next_topics:
      limitedSessions.length > 0
        ? limitedSessions.filter(s => s.date === limitedSessions[0].date).map(s => s.topic_number)
        : [],
  };

  return { course: courseInfo, sessions: limitedSessions };
}

function generateKompaktkursSchedule(
  kk: Awaited<ReturnType<typeof getActiveKompaktkurse>>[number]
): { course: PublicCourseInfo; sessions: TheorySession[] } {
  const kkStart = new Date(kk.start_date);
  kkStart.setHours(0, 0, 0, 0);
  const kkEnd = new Date(kk.end_date);
  kkEnd.setHours(0, 0, 0, 0);
  const topicCycle = getTopicCycleForClass("B");

  const sessions: TheorySession[] = [];
  let topicNum = 1;
  const current = new Date(kkStart);

  while (current <= kkEnd && topicNum <= 14) {
    const dayOfWeek = (current.getDay() + 6) % 7;

    // Session 1 (morning)
    const topic1 = topicCycle[topicNum - 1];
    if (topic1) {
      sessions.push({
        date: formatDate(current),
        day_of_week: dayOfWeek,
        start_time: kk.session1_start,
        end_time: kk.session1_end,
        topic_number: topicNum,
        topic_type: topic1.type,
        topic_title: { ...topic1.title },
        branch_id: kk.branch_id,
        branch_name: kk.branch.name,
        instructor: kk.instructor,
        source: "kompaktkurs",
        kompaktkurs_name: kk.name,
      });
    }
    topicNum++;

    // Session 2 (afternoon)
    if (topicNum <= 14) {
      const topic2 = topicCycle[topicNum - 1];
      if (topic2) {
        sessions.push({
          date: formatDate(current),
          day_of_week: dayOfWeek,
          start_time: kk.session2_start,
          end_time: kk.session2_end,
          topic_number: topicNum,
          topic_type: topic2.type,
          topic_title: { ...topic2.title },
          branch_id: kk.branch_id,
          branch_name: kk.branch.name,
          instructor: kk.instructor,
          source: "kompaktkurs",
          kompaktkurs_name: kk.name,
        });
      }
      topicNum++;
    }

    current.setDate(current.getDate() + 1);
  }

  const courseInfo: PublicCourseInfo = {
    id: kk.id,
    type: "kompaktkurs",
    branch_id: kk.branch_id,
    branch_name: kk.branch.name,
    class_category: "B",
    days_of_week: [],
    start_time: kk.session1_start,
    end_time: kk.session2_end,
    repeat_interval_weeks: 0,
    sessions_per_cycle: 14,
    topics_per_session: 2,
    instructor: kk.instructor,
    next_session_date: sessions[0]?.date ?? null,
    next_topics:
      sessions.length > 0
        ? sessions.filter(s => s.date === sessions[0].date).map(s => s.topic_number)
        : [],
    name: kk.name,
    start_date: formatDate(kkStart),
    end_date: formatDate(kkEnd),
    notes: kk.notes,
  };

  return { course: courseInfo, sessions };
}

export {
  // Regular courses
  getActiveCourses,
  getAllCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  // Kompaktkurse
  getActiveKompaktkurse,
  getAllKompaktkurse,
  createKompaktkurs,
  updateKompaktkurs,
  deleteKompaktkurs,
  // Calendar
  generatePublicCalendar,
  // Public course endpoints
  getPublicCourseList,
  generateCourseSchedule,
};
