import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Return all students
async function getAllThemes() {
    try {
        const record = await prisma.theme.findMany({
            where: { deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Return single theme
async function getTheme(id) {
    try {
        const record = await prisma.theme.findUnique({
            where: { id: id, deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Update theme
async function updateTheme({ id, data }) {
    try {
        const record = await prisma.theme.update({
            where: { id: id },
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while updating record in database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Create new theme
async function createTheme(data) {
    try {
        const record = prisma.theme.create({
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem creating new record on database!");
    }
    finally {
        await prisma.$disconnect();
    }
}
// Delete theme
async function deleteThemes(ids) {
    try {
        for (const id of ids) {
            const record = await prisma.theme.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
    finally {
        await prisma.$disconnect();
    }
}
export { getAllThemes, getTheme, createTheme, updateTheme, deleteThemes, };
//# sourceMappingURL=theme.js.map