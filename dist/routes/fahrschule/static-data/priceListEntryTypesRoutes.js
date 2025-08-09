import express from "express";
import { getPriceListEntryTypes, getPriceListEntryType, } from "../../../controllers/fahrschule/static-data/priceListEntryTypes.js";
import { protect } from "../../../middleware/account-auth-middleware.js";
const priceListEntryTypeRoutes = express.Router();
// Route to retrieve all price list entry types
priceListEntryTypeRoutes.get("/", protect, getPriceListEntryTypes);
// Route for getting a specific price list entry type by ID
priceListEntryTypeRoutes.route("/:id").get(protect, getPriceListEntryType);
export default priceListEntryTypeRoutes;
//# sourceMappingURL=priceListEntryTypesRoutes.js.map