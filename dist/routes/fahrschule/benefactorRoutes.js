import express from "express";
import { registerBenefactor, updateBenefactor, deleteBenefactor, getBenefactors, getBenefactor, } from "../../controllers/fahrschule/benefactorController.js";
import { protect } from "../../middleware/authMiddleware.js";
const benefactorRoutes = express.Router();
benefactorRoutes.post("/", protect, registerBenefactor);
benefactorRoutes.get("/", protect, getBenefactors);
benefactorRoutes.post("/delete", protect, deleteBenefactor);
benefactorRoutes.route("/:id").get(protect, getBenefactor).patch(protect, updateBenefactor);
export default benefactorRoutes;
//# sourceMappingURL=benefactorRoutes.js.map