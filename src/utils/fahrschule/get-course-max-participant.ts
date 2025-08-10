import prisma from "../../prismaClient.js";

/**
 * Get the maximum number of participants for a course
 * @param courseId - The course ID
 * @returns The max participants or 0 if not found
 */
export default async function getCurrentMaxParticipants(courseId: string): Promise<number> {
  const course = await prisma.trainingCourse.findUnique({
    where: { id: courseId },
    select: { max_participants: true },
  });

  return course?.max_participants ?? 0;
}
