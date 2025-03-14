import asyncHandler from "express-async-handler";
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// @desc        Retrieve all active price list entry types
// @route       GET api/v1/price-list-entry-types
// @access      Private
const getPriceListEntryTypes = asyncHandler(async (_, res) => {
    try {
        const entryTypes = await prisma.priceListEntryType.findMany({
            where: { deleted_at: null }, // Only active records (not deleted)
            orderBy: { created_at: "asc" },
        });
        res.status(200).json(entryTypes);
    }
    catch (error) {
        console.error("Error fetching price list entry types:", error);
        res.status(500).json({
            message: "Internal server error while retrieving price list entry types.",
        });
    }
});
// @desc        Retrieve a single price list entry type by ID
// @route       GET api/v1/price-list-entry-types/:id
// @access      Private
const getPriceListEntryType = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!id) {
        res.status(400).json({ message: "Price list entry type ID is required." });
        return;
    }
    try {
        const entryType = await prisma.priceListEntryType.findUnique({
            where: { id: Number(id) },
        });
        if (!entryType || entryType.deleted_at !== null) {
            res.status(404).json({
                message: "Price list entry type not found or has been deleted.",
            });
            return;
        }
        res.status(200).json(entryType);
    }
    catch (error) {
        console.error(`Error fetching price list entry type with ID ${id}:`, error);
        res.status(500).json({
            message: "Internal server error while retrieving price list entry type.",
        });
    }
});
export { getPriceListEntryTypes, getPriceListEntryType };
//# sourceMappingURL=priceListEntryTypes.js.map