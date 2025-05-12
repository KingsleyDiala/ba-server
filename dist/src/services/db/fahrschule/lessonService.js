import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { validateInstructorAvailability, validateStudentAvailability, validateTrainingCourse, } from "../../../../src/utils/fahrschule/course.js";
import { validateStudents } from "./students.js";
// Return all lessons
async function getAllLessonsService() {
    return prisma.lesson.findMany({
        where: { deleted_at: null },
        include: {
            instructor: true,
            chapters: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_course: {
                include: {
                    classes: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                },
            },
        },
        orderBy: { start: "desc" },
    });
}
// Return single lesson
async function getLessonService(id) {
    if (!id)
        throw new BadRequestError("ID is required to get lesson!");
    await checkLessonExist(id);
    return prisma.lesson.findUnique({
        where: { id },
        include: {
            instructor: true,
            chapters: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_course: {
                include: {
                    classes: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                },
            },
        },
    });
}
async function createLessonService({ payload }) {
    // Validate training course
    await validateTrainingCourse(payload.training_course_id);
    // Validate students
    if (payload.students_id?.length)
        await validateStudents(payload.students_id);
    // Validate availability
    if (payload.instructor_id)
        await validateInstructorAvailability(payload);
    if (payload.students_id)
        await validateStudentAvailability(payload);
    // Create lesson
    const record = await prisma.lesson.create({
        data: {
            training_course_id: payload.training_course_id,
            start: payload.start,
            end: payload.end,
            instructor_id: payload.instructor_id,
            description: payload.description,
            status: payload.status || "GEPLANT",
            chapters: {
                connect: payload.chapter_id.map((id) => ({ id })),
            },
            students: {
                connect: payload.students_id?.map((id) => ({ id })) || [],
            },
        },
        include: {
            instructor: true,
            chapters: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_course: {
                include: {
                    classes: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                },
            },
        },
    });
    return record;
}
async function updateLessonService({ id, data }) {
    if (!id)
        throw new BadRequestError("Lesson id is required!");
    await checkLessonExist(id);
    // Validate inputs
    if (data.students_id?.length)
        await validateStudents(data.students_id);
    // Validate availability
    if (data.start || data.end || data.instructor_id || data.students_id) {
        const existingLesson = await prisma.lesson.findUnique({
            where: { id },
            include: { students: true, instructor: true },
        });
        await validateInstructorAvailability({ ...data, id: id }, existingLesson);
        await validateStudentAvailability({ ...data, id: id }, existingLesson);
    }
    // Update lesson
    const record = await prisma.lesson.update({
        where: { id },
        data: {
            ...data,
            chapters: data.chapter_id
                ? { set: data.chapter_id.map((id) => ({ id })) }
                : undefined,
            students: data.students_id
                ? { set: data.students_id.map((id) => ({ id })) }
                : undefined,
        },
        include: {
            instructor: true,
            chapters: { where: { deleted_at: null } },
            students: { where: { deleted_at: null }, include: { image: true } },
            training_course: {
                include: {
                    classes: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                },
            },
        },
    });
    return record;
}
// Delete lessons
async function deleteLessonsService(ids) {
    if (!ids || !Array.isArray(ids) || !ids.length) {
        throw new BadRequestError("Invalid or missing lesson IDs.");
    }
    await checkLessonExist(ids);
    return prisma.lesson.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
}
// Check lesson exists
async function checkLessonExist(id) {
    if (typeof id === "string") {
        if (!id)
            throw new BadRequestError("ID is required to check if lesson exists!");
        const record = await prisma.lesson.findUnique({
            where: { id, deleted_at: null },
        });
        if (!record)
            throw new NotFoundError(`Invalid lesson id: ${id}.`);
        return true;
    }
    else {
        if (!id.length)
            throw new BadRequestError("No lesson IDs provided.");
        const lessons = await prisma.lesson.findMany({
            where: { id: { in: id }, deleted_at: null },
            select: { id: true },
        });
        const foundIds = lessons.map((x) => x.id);
        if (foundIds.length < id.length) {
            const invalidIds = id.filter((id) => !foundIds.includes(id));
            throw new NotFoundError(`Invalid lesson IDs: ${invalidIds.join(", ")}.`);
        }
        return true;
    }
}
export { getAllLessonsService, getLessonService, createLessonService, updateLessonService, deleteLessonsService, checkLessonExist, };
//# sourceMappingURL=lessonService.js.map