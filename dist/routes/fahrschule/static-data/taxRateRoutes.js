import express from "express";
import { getTaxRate, getTaxRates, } from "../../../controllers/fahrschule/static-data/taxRateController.js";
import { protect } from "../../../middleware/account-auth-middleware.js";
const taxRateRoutes = express.Router();
// Route to retrieve all tax rates
taxRateRoutes.get("/", protect, getTaxRates);
// Route for getting a specific tax rate by ID and updating it
taxRateRoutes.route("/:id").get(protect, getTaxRate);
export default taxRateRoutes;
//# sourceMappingURL=taxRateRoutes.js.map