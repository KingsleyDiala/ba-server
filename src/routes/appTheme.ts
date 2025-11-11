import { Router } from "express";
import { getAppTheme, updateAppTheme } from "@/controllers/appThemeController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";

const appThemeRoute = Router();

appThemeRoute
  .route("/")
  .get(authenticateAccount, getAppTheme)
  .put(authenticateAccount, updateAppTheme);

export default appThemeRoute;
