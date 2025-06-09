import prisma from "../../../prismaClient.js";

// Helper to fetch current max_participants
export default async function getCurrentMaxParticipants(
  courseId: string
): Promise<number> {
  const course = await prisma.trainingCourse.findUnique({
    where: { id: courseId },
    select: { max_participants: true },
  });
  return course?.max_participants ?? 0;
}
