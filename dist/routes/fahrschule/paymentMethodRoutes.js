import express from "express";
import { registerPaymentMethod, updatePaymentMethod, deletePaymentMethod, getPaymentMethods, getPaymentMethod, } from "../../controllers/fahrschule/paymentMethodController.js";
import { protect } from "../../middleware/authMiddleware.js";
const studentPaymentMethodRoutes = express.Router();
studentPaymentMethodRoutes.post("/", protect, registerPaymentMethod);
studentPaymentMethodRoutes.get("/", protect, getPaymentMethods);
studentPaymentMethodRoutes.post("/delete", protect, deletePaymentMethod);
studentPaymentMethodRoutes
    .route("/method")
    .get(protect, getPaymentMethod)
    .patch(protect, updatePaymentMethod);
export default studentPaymentMethodRoutes;
//# sourceMappingURL=paymentMethodRoutes.js.map