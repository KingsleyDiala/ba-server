import prisma from "../../../../src/prismaClient.js";
import { BadRequestError, NotFoundError, } from "../../../../src/middleware/appError.js";
// Check lesson exists
export default async function validateLesson(id) {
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
//# sourceMappingURL=validate-lesson.js.map