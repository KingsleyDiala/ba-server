import express from "express";
import { registerBranch, updateBranch, deleteBranch, getBranches, getBranch, } from "../../controllers/fahrschule/branchController.js";
import { protect } from "../../middleware/authMiddleware.js";
const branchRoutes = express.Router();
branchRoutes.post("/", protect, registerBranch);
branchRoutes.get("/", protect, getBranches);
branchRoutes.post("/delete", protect, deleteBranch);
branchRoutes
    .route("/branch")
    .get(protect, getBranch)
    .patch(protect, updateBranch);
export default branchRoutes;
//# sourceMappingURL=branchRoutes.js.map