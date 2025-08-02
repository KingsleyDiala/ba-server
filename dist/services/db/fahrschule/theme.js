import prisma from "../../../prismaClient.js";
// Return all students
async function getAllThemes(tx) {
    try {
        const client = tx || prisma;
        const record = await client.theme.findMany({
            where: { deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting records from database!");
    }
}
// Return single theme
async function getTheme(id, tx) {
    try {
        const client = tx || prisma;
        const record = await client.theme.findUnique({
            where: { id: id, deleted_at: null },
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem while getting record from database!");
    }
}
// Update theme
async function updateTheme({ id, data }, tx) {
    try {
        const client = tx || prisma;
        const record = await client.theme.update({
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
async function createTheme(data, tx) {
    try {
        const client = tx || prisma;
        const record = client.theme.create({
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem creating new record on database!");
    }
}
// Delete theme
async function deleteThemes(ids, tx) {
    try {
        const client = tx || prisma;
        await client.theme.deleteMany({
            where: { id: { in: ids } },
        });
        return true;
    }
    catch (error) {
        throw new Error("Prisma encountered a problem deleting record/s from database");
    }
}
export { getAllThemes, getTheme, createTheme, updateTheme, deleteThemes };
//# sourceMappingURL=theme.js.map