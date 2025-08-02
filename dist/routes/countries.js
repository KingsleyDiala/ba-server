import express from "express";
import { getAllCountriesController } from "../controllers/countries.js";
import { protect } from "../middleware/authMiddleware.js";
const countriesRoute = express.Router();
countriesRoute.get("/", protect, getAllCountriesController);
export default countriesRoute;
//# sourceMappingURL=countries.js.map