import express from "express";
import {
  getPriceListEntryTypes,
  getPriceListEntryType,
} from "@/controllers/fahrschule/static-data/priceListEntryTypes.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";

const priceListEntryTypeRoutes = express.Router();

// Route to retrieve all price list entry types
priceListEntryTypeRoutes.get("/", authenticateAccount, getPriceListEntryTypes);

// Route for getting a specific price list entry type by ID
priceListEntryTypeRoutes.route("/:id").get(authenticateAccount, getPriceListEntryType);

export default priceListEntryTypeRoutes;
