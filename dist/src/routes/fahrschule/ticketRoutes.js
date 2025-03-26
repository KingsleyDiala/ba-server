import express from "express";
import { registerTicket, updateTicket, deleteTicket, getTickets, getTicket, } from "../../controllers/fahrschule/ticketController.js";
import { protect } from "../../middleware/authMiddleware.js";
import { updateValidatorMiddleware, deleteValidatorMiddleware, registerTicketValidatorMiddleware, } from "../../middleware/validators/auth/reqValidatorMiddleware.js";
const ticketRoutes = express.Router();
ticketRoutes
    .route("/")
    .get(protect, getTickets)
    .post(protect, registerTicketValidatorMiddleware, registerTicket);
ticketRoutes
    .route("/ticket")
    .get(protect, getTicket)
    .patch(protect, updateValidatorMiddleware, updateTicket)
    .delete(protect, deleteValidatorMiddleware, deleteTicket);
export default ticketRoutes;
//# sourceMappingURL=ticketRoutes.js.map