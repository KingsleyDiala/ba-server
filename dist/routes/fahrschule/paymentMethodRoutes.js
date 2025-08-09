import express from "express";
import { registerPaymentMethod, updatePaymentMethod, deletePaymentMethod, getPaymentMethods, getPaymentMethod, } from "../../controllers/fahrschule/paymentMethodController.js";
import { protect } from "../../middleware/account-auth-middleware.js";
import auditLogMiddleware from "../../middleware/auditLogMiddleware.js";
const studentPaymentMethodRoutes = express.Router();
studentPaymentMethodRoutes.post("/", protect, auditLogMiddleware("StudentPaymentMethod"), registerPaymentMethod);
studentPaymentMethodRoutes.get("/", protect, getPaymentMethods);
studentPaymentMethodRoutes.delete("/", protect, auditLogMiddleware("StudentPaymentMethod"), deletePaymentMethod);
studentPaymentMethodRoutes
    .route("/:id")
    .get(protect, getPaymentMethod)
    .patch(protect, auditLogMiddleware("StudentPaymentMethod"), updatePaymentMethod);
export default studentPaymentMethodRoutes;
//# sourceMappingURL=paymentMethodRoutes.js.map