import prisma from "../../../prismaClient.js";
import { ConflictError, BadRequestError, NotFoundError, } from "../../../middleware/appError.js";
/**
 * Checks for overlapping courses at the same branch and with at least one class in common.
 * Dates can touch but not overlap.
 * @param params
 *   - id: string | undefined (for update, pass the course id to exclude it from the check)
 *   - branch_id: string
 *   - class_ids: string[]
 *   - start_date: string (ISO)
 *   - end_date: string (ISO)
 */
export async function validateCourseDateNoOverlap({ id, branch_id, class_ids, start_date, end_date, }) {
    let finalStart = start_date;
    let finalEnd = end_date;
    // If either start or end is missing, id must be present
    if ((!start_date || !end_date) && id) {
        const existing = await prisma.trainingCourse.findUnique({
            where: { id },
            select: { start_date: true, end_date: true },
        });
        if (!existing)
            throw new NotFoundError(`Course with id ${id} not found.`);
        if (!finalStart)
            finalStart = existing.start_date;
        if (!finalEnd)
            finalEnd = existing.end_date;
    }
    if (!finalStart || !finalEnd) {
        throw new BadRequestError("Both start_date and end_date are required for overlap validation.");
    }
    const overlappingCourses = await prisma.trainingCourse.findMany({
        where: {
            branch_id,
            deleted_at: null,
            ...(id && { NOT: { id } }), // Exclude self if updating
            classes: {
                some: {
                    id: { in: class_ids },
                    deleted_at: null,
                },
            },
            AND: [{ start_date: { lt: finalEnd } }, { end_date: { gt: finalStart } }],
        },
        select: { id: true, name: true, start_date: true, end_date: true },
    });
    if (overlappingCourses.length > 0) {
        throw new ConflictError("Die Kurstermine überschneiden sich mit einem anderen Kurs in dieser Filiale und Klasse.", { overlappingCourses });
    }
}
//# sourceMappingURL=validate-course-date-no-overlap.js.map