import express from "express";
import businessRoutes from "./business-routes.js";
import customerRoutes from "./customer-routes.js";
import productRoutes from "./product-routes.js";
import invoiceRoutes from "./invoice-routes.js";
import recurringRoutes from "./recurring-routes.js";
import brandingRoutes from "./branding-routes.js";
import senderPresetRoutes from "./sender-preset-routes.js";
import bankAccountPresetRoutes from "./bank-account-preset-routes.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import { resolveBusinessId } from "@/middleware/resolve-business-middleware.js";

const standaloneRoutes = express.Router();

// Business routes handle their own auth (some don't need businessId resolution)
standaloneRoutes.use("/businesses", businessRoutes);

// All other standalone routes: authenticate + resolve businessId automatically
standaloneRoutes.use(authenticateAccount, resolveBusinessId);

// Mount customer routes
standaloneRoutes.use("/customers", customerRoutes);

// Mount product routes
standaloneRoutes.use("/products", productRoutes);

// Mount invoice routes
standaloneRoutes.use("/invoices", invoiceRoutes);

// Mount recurring invoice routes
standaloneRoutes.use("/recurring", recurringRoutes);

// Mount branding routes
standaloneRoutes.use("/branding", brandingRoutes);

// Mount sender preset routes
standaloneRoutes.use("/sender-presets", senderPresetRoutes);

// Mount bank account preset routes
standaloneRoutes.use("/bank-account-presets", bankAccountPresetRoutes);

export default standaloneRoutes;
