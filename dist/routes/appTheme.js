import express from "express";
import { getAppTheme, updateAppTheme, } from "../controllers/appThemeController.js";
import { protect } from "../middleware/account-auth-middleware.js";
const appThemeRoute = express.Router();
appThemeRoute.route("/").get(protect, getAppTheme).put(protect, updateAppTheme);
export default appThemeRoute;
//# sourceMappingURL=appTheme.js.map