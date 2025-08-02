import express from "express";
import { getAppTheme, updateAppTheme, } from "../controllers/appThemeController.js";
import { protect } from "../middleware/authMiddleware.js";
const appThemeRoutes = express.Router();
appThemeRoutes
    .route("/")
    .get(protect, getAppTheme)
    .put(protect, updateAppTheme);
export default appThemeRoutes;
//# sourceMappingURL=appTheme.js.map