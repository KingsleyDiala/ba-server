import express from "express";
import {
  registerTicket,
  updateTicket,
  deleteTicket,
  getTickets,
  getTicket,
} from "../../controllers/fahrschule/ticketController.js";
import { protect } from "../../middleware/authMiddleware.js";
import {
  updateValidatorMiddleware,
  deleteValidatorMiddleware,
  registerTicketValidatorMiddleware,
} from "../../middleware/validators/auth/reqValidatorMiddleware.js";
import auditLogMiddleware from "../../../src/middleware/auditLogMiddleware.js";

const ticketRoutes = express.Router();

ticketRoutes
  .route("/")
  .get(protect, getTickets)
  .post(
    protect,
    registerTicketValidatorMiddleware,
    auditLogMiddleware("Ticket"),
    registerTicket
  );
ticketRoutes
  .route("/ticket")
  .get(protect, getTicket)
  .patch(
    protect,
    updateValidatorMiddleware,
    auditLogMiddleware("Ticket"),
    updateTicket
  )
  .delete(
    protect,
    deleteValidatorMiddleware,
    auditLogMiddleware("Ticket"),
    deleteTicket
  );

export default ticketRoutes;
