import prisma from "../../../src/prismaClient.js";
// Helper to fetch current max_participants
export default async function getCurrentMaxParticipants(courseId) {
    const course = await prisma.trainingCourse.findUnique({
        where: { id: courseId },
        select: { max_participants: true },
    });
    return course?.max_participants ?? 0;
}
//# sourceMappingURL=get-course-max-participant.js.map