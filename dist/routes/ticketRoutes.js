import express from "express";
import { registerTicket, updateTicket, deleteTicket, getTickets, getTicket, } from "../controllers/ticketController.js";
import { protect } from "../middleware/authMiddleware.js";
const ticketRoutes = express.Router();
ticketRoutes.route('/').get(protect, getTickets).post(protect, registerTicket);
ticketRoutes
    .route("/ticket")
    .get(protect, getTicket)
    .patch(protect, updateTicket)
    .delete(protect, deleteTicket);
export default ticketRoutes;
//# sourceMappingURL=ticketRoutes.js.map