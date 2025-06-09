import { BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
import prisma from "../../../prismaClient.js";
// Check course exist
export default async function checkCourseExist(id) {
    if (!id) {
        throw new BadRequestError("ID is required to check if course exists!");
    }
    if (typeof id === "string") {
        const record = await prisma.trainingCourse.findUnique({
            where: {
                id: id,
                deleted_at: null,
            },
        });
        if (!record)
            throw new NotFoundError(`Invalid course id: ${id}.`);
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
//# sourceMappingURL=check-course-exists.js.map