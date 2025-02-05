import express from "express";
import { registerBenefactor, updateBenefactor, deleteBenefactor, getBenefactors, getBenefactor, } from "../../controllers/fahrschule/benefactorController.js";
import { protect } from "../../middleware/authMiddleware.js";
import validateExactFields from "../../middleware/validators/fahrschule/validateExactFields.js";
import { createBenefactorValidatorMiddleware, updateBenefactorValidatorMiddleware, deleteBenefactorValidatorMiddleware, } from "../../middleware/validators/fahrschule/benefactorValidationMiddleware.js";
const benefactorRoutes = express.Router();
const createFields = [
    "name",
    "address",
    "additional_address",
    "city",
    "postcode",
    "telephone",
    "telephone_office",
    "email",
    "info",
    "branch_id",
    "payment_method_id",
];
const updateFields = [
    ...createFields,
    "archived_at",
    "deleted_at",
    "students",
    "status",
];
benefactorRoutes.post("/", validateExactFields(createFields), createBenefactorValidatorMiddleware, protect, registerBenefactor);
benefactorRoutes.get("/", protect, getBenefactors);
benefactorRoutes.post("/delete", protect, deleteBenefactorValidatorMiddleware, deleteBenefactor);
benefactorRoutes
    .route("/:id")
    .get(protect, getBenefactor)
    .patch(protect, validateExactFields(updateFields), updateBenefactorValidatorMiddleware, updateBenefactor);
export default benefactorRoutes;
//# sourceMappingURL=benefactorRoutes.js.map