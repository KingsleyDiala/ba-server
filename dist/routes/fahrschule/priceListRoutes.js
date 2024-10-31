import express from "express";
import { registerPriceList as createPriceList, updatePriceList, getPriceList, getPriceLists, deletePriceList, } from "../../controllers/fahrschule/priceListController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { createPriceListValidatorMiddleware as validateCreateBody, updatePriceListValidatorMiddleware as validateUpdateBody, } from "../../middleware/validators/fahrschule/priceListMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
const priceListRoutes = express.Router();
// Define allowed fields for price list operations
const allowedFields = [
    "id",
    "name",
    "is_standard",
    "items",
    "students",
    "deleted_at",
    "archived_at",
    "status",
];
// Middleware to handle validation and authentication
const validateFields = validateExactFields(allowedFields);
const validateCreate = [protect, validateFields, validateCreateBody];
const validateUpdate = [protect, validateFields, validateUpdateBody];
// Define routes for price lists
priceListRoutes
    .route("/")
    .get(protect, getPriceLists) // Fetch all price lists
    .post(validateCreate, createPriceList) // Create a new price list
    .delete(protect, deletePriceList); // Delete a price list (if applicable)
priceListRoutes
    .route("/:id") // Route to handle specific price lists by ID
    .get(protect, getPriceList) // Get a specific price list by ID
    .patch(validateUpdate, updatePriceList); // Update a specific price list by ID
export default priceListRoutes;
//# sourceMappingURL=priceListRoutes.js.map