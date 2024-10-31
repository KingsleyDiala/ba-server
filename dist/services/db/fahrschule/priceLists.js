import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
class PriceListService {
    // Fetch all price lists with related data
    async getAll() {
        try {
            return await prisma.priceList.findMany({
                where: { deleted_at: null },
                include: { items: true },
                orderBy: { created_at: "asc" },
            });
        }
        catch (error) {
            console.error("Error retrieving all price lists:", error);
            throw new Error("Failed to retrieve all price lists.");
        }
    }
    // Fetch a single price list by ID with related data
    async getById(id) {
        try {
            return await prisma.priceList.findUnique({
                where: { id, deleted_at: null },
                include: { items: true },
            });
        }
        catch (error) {
            console.error(`Error retrieving price list with ID ${id}:`, error);
            throw new Error("Failed to retrieve price list.");
        }
    }
    // Update a price list and connect related items and students if provided
    async update(data) {
        try {
            return await prisma.priceList.update({
                where: { id: data.id },
                data: {
                    name: data.name || undefined,
                    is_standard: data.is_standard || undefined,
                    items: data.items
                        ? { set: data.items.map((x) => ({ id: x })) }
                        : undefined,
                    students: data.students
                        ? { set: data.students.map((x) => ({ id: x })) }
                        : undefined,
                },
                include: { items: true },
            });
        }
        catch (error) {
            console.error("Error updating price list:", error);
            throw new Error("Failed to update price list.");
        }
    }
    // Create a new price list with optional related items and students
    async create(data) {
        try {
            return await prisma.priceList.create({
                data: {
                    name: data.name,
                    is_standard: data.is_standard || false,
                    items: data.items
                        ? { connect: data.items.map((x) => ({ id: x })) }
                        : undefined,
                    students: data.students
                        ? { connect: data.students.map((x) => ({ id: x })) }
                        : undefined,
                },
                include: { items: true },
            });
        }
        catch (error) {
            console.error("Error creating price list:", error);
            throw new Error("Failed to create price list.");
        }
    }
    // Delete price lists by IDs in a transaction
    async deleteByIds(ids) {
        try {
            await prisma.$transaction(async (prisma) => {
                await prisma.priceList.deleteMany({ where: { id: { in: ids } } });
            });
            return true;
        }
        catch (error) {
            console.error("Error deleting price lists:", error);
            throw new Error("Failed to delete price lists.");
        }
    }
    // Check if a price list exists by ID
    async exists(id) {
        try {
            const record = await prisma.priceList.findUnique({ where: { id } });
            return !!record;
        }
        catch (error) {
            console.error("Error checking existence of price list:", error);
            throw new Error("Failed to check if price list exists.");
        }
    }
}
export default new PriceListService();
//# sourceMappingURL=priceLists.js.map