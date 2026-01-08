import { LessonStatus, Prisma } from "@prisma/client";
import { parseISO, format, isValid, areIntervalsOverlapping } from "date-fns";
import { de } from "date-fns/locale";
import prisma from "@/prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { UpdateCourseInput } from "@/services/db/fahrschule/courses.js";
import { customAlphabet } from "nanoid";
import { getBlockOverrides } from "@/services/db/fahrschule/availabilityOverride.js";

// Types
export interface LessonBody {
  id?: string;
  instructor_id?: string;
  students_id?: string[];
  chapter_id?: string[];
  description?: string;
  start?: string;
  end?: string;
  status?: LessonStatus;
  archived_at?: string | null;
  deleted_at?: string | null;
}

export interface CreateCourseBody {
  name?: string;
  description?: string;
  branch_id?: string;
  start_date?: string;
  end_date?: string;
  max_participants?: number;
  overbooking?: boolean;
  bookable_online?: boolean;
  status?: string;
  classes?: string[];
  students?: string[];
}

export async function validateInstructorAvailability(
  lesson: LessonBody,
  existingLesson?: { start: Date; end: Date; instructor_id?: string } | null
): Promise<void> {
  const instructorId = lesson.instructor_id || existingLesson?.instructor_id;
  if (!instructorId) {
    return;
  }

  const instructor = await prisma.drivingInstructor.findUnique({
    where: { id: instructorId },
    include: {
      availability: { where: { deleted_at: null } },
      training_appointments: { where: { deleted_at: null, status: { not: "CANCELLED" } } },
      lessons: { where: { deleted_at: null } },
    },
  });

  const payloadStart = parseISO(lesson.start || existingLesson!.start.toISOString());
  const payloadEnd = lesson.end
    ? parseISO(lesson.end)
    : existingLesson && existingLesson.end
      ? existingLesson.end instanceof Date
        ? existingLesson.end
        : parseISO(existingLesson.end)
      : undefined;

  if (!payloadEnd) {
    throw new BadRequestError("End date is required.");
  }

  // Check day availability
  const slotDay = format(payloadStart, "EEEE", { locale: de });
  const isDayUnavailable = instructor.availability.some(e => e.day === slotDay && !e.is_available);
  if (isDayUnavailable) {
    throw new ConflictError(
      `${instructor.first_name} ${instructor.last_name} ist am ${slotDay} nicht verfügbar`,
      { unavailable: true, title: "Unverfügbarer Dozent" }
    );
  }

  // Check for block overrides on this date
  const blockedDates = await getBlockOverrides(instructorId, [payloadStart]);
  if (blockedDates.length > 0) {
    throw new ConflictError(
      `${instructor.first_name} ${instructor.last_name} hat diesen Tag blockiert.`,
      { isBlocked: true, title: "Tag blockiert" }
    );
  }

  // Check overlapping training appointments
  const overlappingAppointment = instructor.training_appointments.find(appt => {
    const apptStart = parseISO(appt.start.toISOString());
    const apptEnd = parseISO(appt.end.toISOString());
    return areIntervalsOverlapping(
      { start: payloadStart, end: payloadEnd },
      { start: apptStart, end: apptEnd },
      { inclusive: false }
    );
  });

  if (overlappingAppointment) {
    throw new ConflictError(
      `Der Unterrichtstermin überschneidet sich mit einem bereits bestehenden Termin. ${
        instructor.first_name
      } ${instructor.last_name} ist am ${format(
        overlappingAppointment.start,
        "dd. MMM yyyy 'von' HH:mm"
      )} bis ${format(overlappingAppointment.end, "HH:mm 'Uhr.'")} nicht verfügbar.`,
      {
        data: overlappingAppointment,
        isOverlapping: true,
        title: "Überschneidende Termine",
      }
    );
  }

  // Check overlapping lessons
  const overlappingLesson = instructor.lessons
    .filter(l => l.id !== lesson.id)
    .find(l => {
      const lessonStart = parseISO(l.start.toISOString());
      const lessonEnd = parseISO(l.end.toISOString());
      return areIntervalsOverlapping(
        { start: payloadStart, end: payloadEnd },
        { start: lessonStart, end: lessonEnd },
        { inclusive: false }
      );
    });

  if (overlappingLesson) {
    throw new ConflictError(
      `Der Unterrichtstermin überschneidet sich mit einem bereits bestehenden Termin. ${
        instructor.first_name
      } ${instructor.last_name} hat bereits einen Unterricht am ${format(
        overlappingLesson.start,
        "dd. MMM yyyy 'von' HH:mm"
      )} bis ${format(overlappingLesson.end, "HH:mm 'Uhr.'")}.`,
      {
        data: overlappingLesson,
        isOverlapping: true,
        title: "Überschneidende Termine",
      }
    );
  }
}

export async function validateStudentAvailability(
  lesson: LessonBody,
  existingLesson?: { start: Date; end: Date; students: { id: string }[] } | null
): Promise<void> {
  const studentsId = lesson.students_id || existingLesson?.students.map(s => s.id);
  if (!studentsId?.length) {
    return;
  }

  const payloadStart = parseISO(lesson.start || existingLesson!.start.toISOString());
  const payloadEnd = parseISO(lesson.end || existingLesson!.end.toISOString());

  for (const studentId of studentsId) {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        appointments: { where: { deleted_at: null } },
        lessons: { where: { deleted_at: null } },
      },
    });

    // Check overlapping appointments
    const overlappingAppointment = student.appointments.find(appt => {
      const apptStart = parseISO(appt.start.toISOString());
      const apptEnd = parseISO(appt.end.toISOString());
      return areIntervalsOverlapping(
        { start: payloadStart, end: payloadEnd },
        { start: apptStart, end: apptEnd },
        { inclusive: false }
      );
    });

    if (overlappingAppointment) {
      throw new ConflictError(
        `Der Unterrichtstermin überschneidet sich mit einem bereits bestehenden Termin. ${
          student.first_name
        } ${student.middle_name ?? ""} ${student.last_name}: ${
          overlappingAppointment.type
        } am ${format(
          overlappingAppointment.start,
          "dd. MMM yyyy 'von' HH:mm"
        )} bis ${format(overlappingAppointment.end, "HH:mm 'Uhr.'")}`,
        {
          data: overlappingAppointment,
          isOverlapping: true,
          title: "Überschneidende Termine",
        }
      );
    }

    // Check overlapping lessons
    const overlappingLesson = student.lessons
      .filter(l => l.id !== lesson.id)
      .find(l => {
        const lessonStart = parseISO(l.start.toISOString());
        const lessonEnd = parseISO(l.end.toISOString());
        return areIntervalsOverlapping(
          { start: payloadStart, end: payloadEnd },
          { start: lessonStart, end: lessonEnd },
          { inclusive: false }
        );
      });

    if (overlappingLesson) {
      throw new ConflictError(
        `Der Unterrichtstermin überschneidet sich mit einem bereits bestehenden Termin. ${
          student.first_name
        } ${student.middle_name ?? ""} ${student.last_name}: Theorieunterricht am ${format(
          overlappingLesson.start,
          "dd. MMM yyyy 'um' HH:mm 'Uhr'"
        )} und endet am ${format(overlappingLesson.end, "dd. MMM yyyy 'um' HH:mm 'Uhr.'")}`,
        {
          data: overlappingLesson,
          isOverlapping: true,
          title: "Überschneidende Termine",
        }
      );
    }
  }
}

// Data Preparation
export async function prepareCourseUpdateData(
  _: string,
  data: UpdateCourseInput["data"]
): Promise<Prisma.TrainingCourseUpdateInput> {
  const courseData: Prisma.TrainingCourseUpdateInput = {
    ...data,
    classes: data.classes?.length
      ? { connect: data.classes.map(classId => ({ id: classId })) }
      : undefined,
    students: data.students?.length ? { connect: data.students.map(id => ({ id })) } : undefined,
  };

  if (data.lesson) {
    if (data.lesson.id) {
      const lesson = await prisma.lesson.findUnique({
        where: { id: data.lesson.id },
      });
      courseData.lessons = {
        update: {
          where: { id: data.lesson.id },
          data: {
            ...(data.lesson.instructor_id && {
              instructor: { connect: { id: data.lesson.instructor_id } },
            }),
            ...(data.lesson.chapter_id && {
              chapters: { set: data.lesson.chapter_id.map(id => ({ id })) },
            }),
            ...(data.lesson.students_id && {
              students: {
                set: data.lesson.students_id.map(id => ({ id })),
              },
            }),
            ...(data.lesson.description && {
              description: data.lesson.description,
            }),
            ...(data.lesson.start || data.lesson.end
              ? {
                  ...(data.lesson.start && {
                    start: data.lesson.start,
                    prev_start: lesson?.start,
                  }),
                  ...(data.lesson.end && {
                    end: data.lesson.end,
                    prev_end: lesson?.end,
                  }),
                  status: "RESCHEDULED",
                }
              : {}),
            ...(data.lesson.status && { status: data.lesson.status }),
            ...(data.lesson.archived_at !== undefined && {
              archived_at: data.lesson.archived_at,
            }),
            ...(data.lesson.deleted_at !== undefined && {
              deleted_at: data.lesson.deleted_at,
            }),
          },
        },
      };
    } else {
      courseData.lessons = {
        create: {
          instructor_id: data.lesson.instructor_id!,
          end: data.lesson.end!,
          start: data.lesson.start!,
          chapters: {
            connect: data.lesson.chapter_id!.map(id => ({ id })),
          },
          ...(data.lesson.students_id && {
            students: {
              connect: data.lesson.students_id.map(id => ({ id })),
            },
          }),
          ...(data.lesson.description && {
            description: data.lesson.description,
          }),
        },
      };
    }
  }

  // Remove lesson to avoid Prisma invocation error
  delete (courseData as any).lesson;

  return courseData;
}

// Generate unique course ID
export async function generateUniqueCourseId(): Promise<string> {
  const nanoid = customAlphabet("0123456789", 10);
  let courseId: string;
  let exists = true;

  while (exists) {
    courseId = nanoid();
    const course = await prisma.trainingCourse.findUnique({
      where: { id: courseId },
    });
    exists = !!course;
  }

  return courseId;
}

// Validate course dates
export function validateCourseDates(startDate: string, endDate: string): void {
  const parsedStart = parseISO(startDate);
  const parsedEnd = parseISO(endDate);

  // Check valid ISO format
  if (!isValid(parsedStart) || !isValid(parsedEnd)) {
    throw new BadRequestError("start_date and end_date must be valid ISO date strings");
  }

  // Ensure start_date <= end_date
  if (parsedStart > parsedEnd) {
    throw new BadRequestError("start_date must be less than or equal to end_date");
  }

  // Ensure dates are not in the past
  const now = new Date();
  if (parsedStart < now || parsedEnd < now) {
    throw new BadRequestError("start_date and end_date must not be in the past");
  }
}

// Prepare data for course creation
export function prepareCourseCreateData(
  courseId: string,
  payload: CreateCourseBody
): Prisma.TrainingCourseCreateInput {
  return {
    id: courseId,
    name: payload.name,
    description: payload.description,
    start_date: payload.start_date,
    end_date: payload.end_date,
    max_participants: payload.max_participants ?? 0,
    overbooking: payload.overbooking ?? false,
    bookable_online: payload.bookable_online ?? false,
    branch: { connect: { id: payload.branch_id } },
    classes: payload.classes?.length ? { connect: payload.classes.map(id => ({ id })) } : undefined,
    students: payload.students?.length
      ? { connect: payload.students.map(id => ({ id })) }
      : undefined,
  };
}

// Validate Course
export async function validateTrainingCourse(ids: string | string[]): Promise<void> {
  if (!ids || (Array.isArray(ids) && ids.length === 0)) {
    throw new BadRequestError("Provide a course id.");
  }

  if (Array.isArray(ids)) {
    const records = await prisma.trainingCourse.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const course = records.map(x => x.id);
      const invalidIds = ids.filter(id => !course.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(`Invalid course ids: ${invalidIds.join(", ")}`);
      }
    }
  } else {
    const record = await prisma.trainingCourse.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(`Invalid course id: ${record}`);
    }
  }
}
