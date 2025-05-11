import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError, } from "../../../middleware/appError.js";
import { validateClasses } from "./classes.js";
import { validateStudents } from "./students.js";
import { generateUniqueCourseId, prepareCourseCreateData, prepareCourseUpdateData, validateCourseDates, validateInstructorAvailability, validateStudentAvailability, } from "../../../../src/utils/fahrschule/course.js";
// Return all courses
async function getAllCourses() {
    const record = await prisma.trainingCourse.findMany({
        where: { deleted_at: null },
        include: {
            classes: { where: { deleted_at: null } },
            lessons: {
                where: { deleted_at: null },
                include: {
                    instructor: true,
                    chapters: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                    training_course: {
                        include: {
                            classes: true,
                            students: {
                                where: { deleted_at: null },
                                include: { image: true },
                            },
                        },
                    },
                },
                orderBy: { created_at: "desc" },
            },
            branch: true,
            students: {
                where: { deleted_at: null },
                include: { image: true },
                orderBy: { first_name: "asc" },
            },
        },
        orderBy: { start_date: "desc" },
    });
    return record;
}
// Return single course
async function getCourse(id) {
    if (!id) {
        throw new BadRequestError("ID is required to get course!");
    }
    await checkCourseExist(id);
    const record = await prisma.trainingCourse.findUnique({
        where: { id: id },
        include: {
            classes: { where: { deleted_at: null } },
            lessons: {
                where: { deleted_at: null },
                include: {
                    instructor: true,
                    chapters: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                    training_course: {
                        include: {
                            classes: true,
                            students: {
                                where: { deleted_at: null },
                                include: { image: true },
                            },
                        },
                    },
                },
                orderBy: { created_at: "desc" },
            },
            branch: true,
            students: {
                where: { deleted_at: null },
                include: { image: true },
            },
        },
    });
    return record;
}
async function createCourse({ payload }) {
    // Validate required fields
    if (!payload.name ||
        !payload.start_date ||
        !payload.end_date ||
        !payload.branch_id) {
        throw new BadRequestError("Name, start_date, end_date, and branch_id are required");
    }
    // Validate dates
    validateCourseDates(payload.start_date, payload.end_date);
    // Validate classes and students
    if (payload.classes?.length)
        await validateClasses(payload.classes);
    if (payload.students?.length)
        await validateStudents(payload.students);
    // Validate participant limits
    if (!payload.overbooking &&
        payload.students?.length &&
        payload.max_participants) {
        if (payload.students.length > payload.max_participants) {
            throw new ConflictError("Der ausgewählten Teilnehmer darf die maximale Teilnehmerzahl nicht überschreiten.", { title: "Maximale Teilnehmerzahl überschritten" });
        }
    }
    // Ensure at least one class in which the student is enrolled is part of the course
    if (payload.students?.length) {
        for (const studentId of payload.students) {
            const student = await prisma.student.findUnique({
                where: { id: studentId },
                include: { classes: true },
            });
            if (!student) {
                throw new NotFoundError(`Student with ID ${studentId} not found.`);
            }
            const studentClassIds = student.classes.map((cls) => cls.id);
            const courseClassIds = payload.classes || [];
            const hasValidClass = studentClassIds.some((classId) => courseClassIds.includes(classId));
            if (!hasValidClass) {
                const studentFullName = [
                    student.first_name,
                    student.middle_name,
                    student.last_name,
                ]
                    .filter(Boolean)
                    .join(" ");
                throw new ConflictError(`Der Schüler ${studentFullName} ist in keiner der Klassen des Kurses eingeschrieben.`, { title: "Ungültige Schülerklassen" });
            }
        }
    }
    // Generate unique course ID
    const courseId = await generateUniqueCourseId();
    // Prepare data for creation
    const courseData = prepareCourseCreateData(courseId, payload);
    // Create course
    const record = await prisma.trainingCourse.create({
        data: courseData,
        include: {
            classes: { where: { deleted_at: null } },
            lessons: {
                where: { deleted_at: null },
                include: {
                    instructor: true,
                    chapters: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                    training_course: {
                        include: {
                            classes: true,
                            students: {
                                where: { deleted_at: null },
                                include: { image: true },
                            },
                        },
                    },
                },
                orderBy: { created_at: "desc" },
            },
            branch: true,
            students: {
                where: { deleted_at: null },
                include: { image: true },
                orderBy: { first_name: "asc" },
            },
        },
    });
    return record;
}
async function updateCourse({ id, data }) {
    if (!id)
        throw new BadRequestError("Course id is required!");
    await checkCourseExist(id);
    // Validate inputs
    if (data.classes?.length)
        await validateClasses(data.classes);
    if (data.students)
        await validateStudents(data.students);
    if (data.lesson) {
        if (data.lesson.id) {
            await validateLesson(data.lesson.id);
        }
        else if (!data.lesson.start ||
            !data.lesson.end ||
            !data.lesson.instructor_id ||
            !data.lesson.chapter_id) {
            throw new BadRequestError("All fields must be provided to create a lesson: start, end, chapter_id, instructor_id");
        }
    }
    // Validate participant limits
    if (!data.overbooking && data.students) {
        const maxParticipants = data.max_participants ?? (await getCurrentMaxParticipants(id));
        if (data.students.length > maxParticipants) {
            throw new ConflictError("Der ausgewählten Teilnehmer darf die maximale Teilnehmerzahl nicht überschreiten.", { title: "Maximale Teilnehmerzahl überschritten" });
        }
    }
    // Validate lesson availability
    if (data.lesson &&
        (data.lesson.start ||
            !data.lesson.end ||
            data.lesson.instructor_id ||
            data.lesson.students_id)) {
        const existingLesson = data.lesson.id
            ? await prisma.lesson.findUnique({
                where: { id: data.lesson.id },
                include: { students: true, instructor: true },
            })
            : undefined;
        await validateInstructorAvailability(data.lesson, existingLesson);
        await validateStudentAvailability(data.lesson, existingLesson);
    }
    // Prepare update data
    const courseData = await prepareCourseUpdateData(id, data);
    // Update course
    const record = await prisma.trainingCourse.update({
        where: { id },
        data: courseData,
        include: {
            classes: { where: { deleted_at: null } },
            branch: true,
            lessons: {
                where: { deleted_at: null },
                include: {
                    instructor: true,
                    chapters: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                    training_course: {
                        include: {
                            classes: true,
                            students: {
                                where: { deleted_at: null },
                                include: { image: true },
                            },
                        },
                    },
                },
                orderBy: { created_at: "desc" },
            },
            students: {
                where: { deleted_at: null },
                include: { image: true },
                orderBy: { first_name: "asc" },
            },
        },
    });
    return record;
}
// Helper to fetch current max_participants
async function getCurrentMaxParticipants(courseId) {
    const course = await prisma.trainingCourse.findUnique({
        where: { id: courseId },
        select: { max_participants: true },
    });
    return course?.max_participants ?? 0;
}
// Delete course
async function deleteCourses(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new BadRequestError("Invalid or missing course IDs.");
    }
    // Validate courses
    await checkCourseExist(ids);
    const deletedCourses = await prisma.trainingCourse.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
    });
    return deletedCourses;
}
// Check course exist
async function checkCourseExist(id) {
    if (typeof id === "string") {
        if (!id) {
            throw new Error("ID is required to check if course exists!");
        }
        const record = await prisma.trainingCourse.findUnique({
            where: {
                id: id,
                deleted_at: null,
            },
        });
        if (!record)
            throw new NotFoundError(`Invalid class id: ${id}.`);
        return true;
    }
    else {
        if (!id.length)
            throw new BadRequestError("No course id provided.");
        const classes = (await prisma.class.findMany({
            where: { id: { in: id } },
            select: { id: true },
        })).map((x) => x.id);
        if (classes.length < id.length) {
            // Extract missing ids
            const invalidIds = id.filter((id) => !classes.includes(id));
            if (invalidIds.length) {
                throw new NotFoundError(`Invalid class ids: ${invalidIds}.`);
            }
        }
        return true;
    }
}
// Check lesson exists
async function validateLesson(id) {
    if (typeof id === "string") {
        if (!id) {
            throw new BadRequestError("ID is required to check if lesson exists!");
        }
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
        const lessons = (await prisma.lesson.findMany({
            where: { id: { in: id }, deleted_at: null },
            select: { id: true },
        })).map((x) => x.id);
        if (lessons.length < id.length) {
            const invalidIds = id.filter((id) => !lessons.includes(id));
            throw new NotFoundError(`Invalid lesson IDs: ${invalidIds.join(", ")}.`);
        }
        return true;
    }
}
// Return all courses
async function getLessonChaptersService(props) {
    // Prepare where clause
    let whereClause = {
        deleted_at: null,
    };
    // Append class ids if present
    if (props.class_id && props.class_id.length) {
        whereClause.class = { id: { in: props.class_id }, deleted_at: null };
    }
    const chapters = await prisma.chapter.findMany({
        where: whereClause,
        include: {
            lessons: {
                where: { deleted_at: null },
                include: {
                    chapters: { where: { deleted_at: null } },
                    students: { where: { deleted_at: null }, include: { image: true } },
                },
            },
            class: true,
        },
    });
    // Return unique chapters with aggregated class names if duplicate is false
    if (!props.duplicate) {
        const uniqueMap = new Map();
        for (const chapter of chapters) {
            const key = `${chapter.name}_${chapter.description || ""}`;
            const existing = uniqueMap.get(key);
            if (!existing || chapter.updated_at > existing.chapter.updated_at) {
                uniqueMap.set(key, {
                    chapter,
                    classNames: new Set(existing?.classNames || []).add(chapter.class.name),
                });
            }
            else {
                existing.classNames.add(chapter.class.name);
            }
        }
        return Array.from(uniqueMap.values()).map(({ chapter, classNames }) => ({
            ...chapter,
            classes: Array.from(classNames).sort().join(", "),
        }));
    }
    return chapters;
}
export { getLessonChaptersService, validateLesson, getAllCourses, getCourse, createCourse, updateCourse, deleteCourses, checkCourseExist, };
//# sourceMappingURL=courses.js.map