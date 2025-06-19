import prisma from "../../../prismaClient.js";
class PriceListEntryTypeService {
    // Get all entry types, with optional filters
    async getAll(filters) {
        const where = { deleted_at: null };
        if (filters?.id)
            where.id = filters.id;
        if (filters?.category)
            where.category = filters.category;
        if (filters?.categories && filters.categories.length > 0) {
            where.category = { in: filters.categories };
        }
        if (filters?.name) {
            where.name = { contains: filters.name, mode: "insensitive" };
        }
        if (filters?.search) {
            where.OR = [
                { name: { contains: filters.search, mode: "insensitive" } },
                { description: { contains: filters.search, mode: "insensitive" } },
            ];
        }
        return prisma.priceListEntryType.findMany({
            where,
            orderBy: { created_at: "asc" },
            include: filters?.includeItems ? { price_list_items: true } : undefined,
        });
    }
    // Create a new entry type
    async create(data) {
        return prisma.priceListEntryType.create({
            data: {
                name: data.name,
                description: data.description,
                category: data.category || "SONSTIGE",
            },
        });
    }
    // Update an entry type
    async update(id, data) {
        return prisma.priceListEntryType.update({
            where: { id },
            data: {
                name: data.name,
                description: data.description,
                category: data.category,
                archived_at: data.archived_at,
                deleted_at: data.deleted_at,
            },
        });
    }
    // Soft delete (set deleted_at)
    async delete(id) {
        await prisma.priceListEntryType.update({
            where: { id },
            data: { deleted_at: new Date() },
        });
        return true;
    }
    // Check if an entry type exists by ID
    async exists(id) {
        const record = await prisma.priceListEntryType.findUnique({
            where: { id },
        });
        return !!record;
    }
}
export default new PriceListEntryTypeService();
//# sourceMappingURL=price-list-products.js.map