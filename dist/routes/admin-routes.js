import express from "express";
import { getCronJobsStatus, getSessionStats, triggerSessionCleanup, testSessionCleanup, getDetailedSessionInfo, triggerCourseStatusUpdateJob, triggerLoginLogCleanupJob, } from "../controllers/admin-controller.js";
import { authenticateAccount, requireAdmin, } from "../middleware/account-auth-middleware.js";
const router = express.Router();
// All admin routes require authentication
router.use(authenticateAccount);
// All admin routes require admin role
router.use(requireAdmin);
// Cron job management
router.get("/cron-jobs/status", getCronJobsStatus);
router.post("/sessions/cleanup/trigger", triggerSessionCleanup);
router.get("/sessions/cleanup/test", testSessionCleanup);
router.post("/courses/status-update/trigger", triggerCourseStatusUpdateJob);
router.post("/login-logs/cleanup/trigger", triggerLoginLogCleanupJob);
// Session analytics
router.get("/sessions/stats", getSessionStats);
router.get("/sessions/detailed", getDetailedSessionInfo);
export default router;
//# sourceMappingURL=admin-routes.js.map