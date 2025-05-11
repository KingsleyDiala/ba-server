import prisma from "../../../prismaClient.js";
class PriceListService {
    // Fetch all price lists with related data
    async getAll() {
        try {
            return await prisma.priceList.findMany({
                where: { deleted_at: null },
                include: {
                    items: true,
                    _count: { select: { students: true, items: true } },
                },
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
                await prisma.priceList.updateMany({
                    where: { id: { in: ids } },
                    data: { deleted_at: new Date() },
                });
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
class PriceListItemService {
    // Fetch all price list items with related data
    async getAll() {
        try {
            return await prisma.priceListItem.findMany({
                where: { deleted_at: null },
                orderBy: { created_at: "desc" },
                include: {
                    class: true,
                    tax_rate: true,
                    entry_type: true,
                    price_list: true,
                },
            });
        }
        catch (error) {
            console.error("Error retrieving all price list items:", error);
            throw new Error("Failed to retrieve all price list items.");
        }
    }
    // Fetch a single price list item by ID
    async getById(id) {
        try {
            const item = await prisma.priceListItem.findUnique({
                where: { id, deleted_at: null },
                include: {
                    class: true,
                    tax_rate: true,
                    entry_type: true,
                    price_list: true,
                },
            });
            if (!item) {
                throw new Error(`Price list item with ID ${id} not found.`);
            }
            return item;
        }
        catch (error) {
            console.error(`Error retrieving price list item with ID ${id}:`, error);
            throw new Error("Failed to retrieve price list item.");
        }
    }
    // Update a price list item
    async update(data) {
        try {
            // Create a new data object to handle conditional connections
            const updateData = {
                ...(data.class_id ? { class: { connect: { id: data.class_id } } } : {}),
                ...(data.entry_type_id
                    ? { entry_type: { connect: { id: data.entry_type_id } } }
                    : {}),
                ...(data.tax_rate_id
                    ? { tax_rate: { connect: { id: data.tax_rate_id } } }
                    : {}),
                ...(data.price_list_id
                    ? { price_list: { connect: { id: data.price_list_id } } }
                    : {}),
                description: data.description || undefined,
                main_class_price: data.main_class_price || undefined,
                additional_class_price: data.additional_class_price || undefined,
                upgrade_price: data.upgrade_price || undefined,
                status: data.status || undefined,
                archived_at: data.archived_at,
                deleted_at: data.deleted_at,
                created_at: data.created_at || undefined,
                print_contract: data.print_contract,
            };
            return await prisma.priceListItem.update({
                where: { id: data.id },
                data: updateData,
                include: {
                    class: true,
                    tax_rate: true,
                    entry_type: true,
                    price_list: true,
                },
            });
        }
        catch (error) {
            console.error("Error updating price list item:", error);
            throw new Error("Failed to update price list item.");
        }
    }
    // Create a new price list item
    async create(data) {
        try {
            return await prisma.priceListItem.create({
                data: {
                    class: { connect: { id: data.class_id } },
                    entry_type: { connect: { id: data.entry_type_id } },
                    description: data.description,
                    main_class_price: data.main_class_price || 0,
                    additional_class_price: data.additional_class_price || 0,
                    upgrade_price: data.upgrade_price || 0,
                    status: data.status || "Aktiv", // Default status
                    price_list: { connect: { id: data.price_list_id } },
                    tax_rate: { connect: { id: data.tax_rate_id } },
                    print_contract: data.print_contract,
                },
                include: {
                    class: true,
                    tax_rate: true,
                    entry_type: true,
                    price_list: true,
                },
            });
        }
        catch (error) {
            console.error("Error creating price list item:", error);
            throw new Error("Failed to create price list item.");
        }
    }
    // Delete price list items by IDs in a transaction
    async deleteByIds(ids) {
        try {
            await prisma.$transaction(async (prisma) => {
                await prisma.priceListItem.deleteMany({ where: { id: { in: ids } } });
            });
            return true;
        }
        catch (error) {
            console.error("Error deleting price list items:", error);
            throw new Error("Failed to delete price list items.");
        }
    }
    // Check if a price list item exists by ID
    async exists(id) {
        try {
            const record = await prisma.priceListItem.findUnique({ where: { id } });
            return !!record;
        }
        catch (error) {
            console.error("Error checking existence of price list item:", error);
            throw new Error("Failed to check if price list item exists.");
        }
    }
}
export { PriceListItemService };
//# sourceMappingURL=priceLists.js.map