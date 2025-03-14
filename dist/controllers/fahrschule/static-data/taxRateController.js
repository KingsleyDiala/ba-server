import asyncHandler from "express-async-handler";
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// @desc        Retrieve all active tax rates
// @route       GET api/v1/tax_rates
// @access      Private
const getTaxRates = asyncHandler(async (_, res) => {
    try {
        const taxRates = await prisma.taxRate.findMany({
            where: { deleted_at: null, is_active: true }, // Only active records
            orderBy: { created_at: "asc" },
        });
        res.status(200).json(taxRates);
    }
    catch (error) {
        console.error("Error fetching tax rates:", error);
        res
            .status(500)
            .json({ message: "Internal server error while retrieving tax rates." });
    }
});
// @desc        Retrieve a single tax rate by ID
// @route       GET api/v1/tax_rates/:id
// @access      Private
const getTaxRate = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!id) {
        res.status(400).json({ message: "Tax rate ID is required." });
        return;
    }
    try {
        const taxRate = await prisma.taxRate.findUnique({
            where: { id: Number(id) },
        });
        if (!taxRate || taxRate.deleted_at !== null) {
            res
                .status(404)
                .json({ message: "Tax rate not found or has been deleted." });
            return;
        }
        res.status(200).json(taxRate);
    }
    catch (error) {
        console.error(`Error fetching tax rate with ID ${id}:`, error);
        res
            .status(500)
            .json({ message: "Internal server error while retrieving tax rate." });
    }
});
export { getTaxRates, getTaxRate };
//# sourceMappingURL=taxRateController.js.map