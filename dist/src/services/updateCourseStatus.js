import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
// Run every day at 00:00
cron.schedule("0 0 * * *", async () => {
    const now = new Date();
    const courses = await prisma.trainingCourse.findMany({
        where: {
            end_date: {
                lte: now,
            },
            status: {
                not: "Abgeschlossen",
            },
        },
    });
    const updatePromises = courses.map((course) => prisma.trainingCourse.update({
        where: { id: course.id },
        data: { status: "Abgeschlossen" },
    }));
    await Promise.all(updatePromises);
});
//# sourceMappingURL=updateCourseStatus.js.map