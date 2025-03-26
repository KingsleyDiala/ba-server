import prisma from "../../../prismaClient.js";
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
}
// Delete theme
async function deleteThemes(ids) {
    try {
        for (const id of ids) {
            await prisma.theme.delete({
                where: { id: id },
            });
        }
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
export { getAllThemes, getTheme, createTheme, updateTheme, deleteThemes };
//# sourceMappingURL=theme.js.map