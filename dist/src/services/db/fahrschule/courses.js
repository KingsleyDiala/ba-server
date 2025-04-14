import prisma from "../../../prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import { generateUniqueNumericalID } from "../auxFunctions.js";
import { checkClassExist } from "./classes.js";
// Return all courses
async function getAllCourses() {
    const record = await prisma.trainingCourse.findMany({
        where: { deleted_at: null },
        include: {
            classes: { where: { deleted_at: null } },
            lessons: {
                where: { deleted_at: null },
                include: { chapter: true, students: true },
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
                include: { chapter: true, students: true },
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
// Create new course
async function createCourse(payload) {
    // Validate classes
    await checkClassExist(payload.classes);
    // generate new id
    let courseID;
    let courseIdExists = true;
    // Generate new id if id already assigned to a user.
    while (courseIdExists) {
        courseID = generateUniqueNumericalID(10);
        const course = await prisma.trainingCourse.findUnique({
            where: { id: courseID },
        });
        courseIdExists = !course ? false : true;
    }
    // Create new course object to be saved in database
    const data = {
        ...payload,
        id: courseID,
    };
    const record = prisma.trainingCourse.create({
        data: {
            ...data,
            classes: { connect: data.classes.map((x) => ({ id: x })) },
        },
        include: {
            classes: { where: { deleted_at: null } },
            lessons: {
                where: { deleted_at: null },
                include: { chapter: true, students: true },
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
async function updateCourse({ id, data, }) {
    if (!id)
        throw new BadRequestError("Course id is required!");
    await checkCourseExist(id);
    // Validate classes
    if (data?.classes?.length) {
        await checkClassExist(data.classes);
    }
    // Validate lesson
    if (data.lesson) {
        if (data.lesson.id) {
            await validateLesson(data.lesson.id);
        }
        else {
            if (!data.lesson.start ||
                !data.lesson.end ||
                !data.lesson.instructor_id ||
                !data.lesson.chapter_id) {
                throw new BadRequestError("All fields must be provided to create a lesson: start, end, chapter_id, instructor_id");
            }
        }
    }
    // Prepare data object
    const courseData = {
        ...data,
        classes: data?.classes?.length
            ? { connect: data.classes.map((classId) => ({ id: classId })) }
            : undefined,
        lessons: data?.lesson
            ? {
                upsert: {
                    where: { id: data.lesson.id || "" },
                    update: data.lesson,
                    create: data.lesson,
                },
            }
            : undefined,
    };
    const record = await prisma.trainingCourse.update({
        where: { id },
        data: courseData,
        include: {
            classes: { where: { deleted_at: null } },
            branch: true,
            lessons: {
                where: { deleted_at: null },
                include: { chapter: true, students: true },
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
// Delete course
async function deleteCourses(ids) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new BadRequestError("Invalid or missing course IDs.");
    }
    // Validate courses
    await checkCourseExist(ids);
    const deletedCourses = await prisma.trainingCourse.deleteMany({
        where: { id: { in: ids } },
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
export { validateLesson, getAllCourses, getCourse, createCourse, updateCourse, deleteCourses, checkCourseExist, };
//# sourceMappingURL=courses.js.map