import express from "express";
import {
  registerTicket,
  updateTicket,
  deleteTicket,
  getTickets,
  getTicket,
} from "@/controllers/fahrschule/ticketController.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";
import {
  updateValidatorMiddleware,
  deleteValidatorMiddleware,
  registerTicketValidatorMiddleware,
} from "@/middleware/validators/generic-validators.js";
import auditLogMiddleware from "@/middleware/auditLogMiddleware.js";

const ticketRoutes = express.Router();

ticketRoutes
  .route("/")
  .get(authenticateAccount, getTickets)
  .post(
    authenticateAccount,
    registerTicketValidatorMiddleware,
    auditLogMiddleware("Ticket"),
    registerTicket
  );
ticketRoutes
  .route("/ticket")
  .get(authenticateAccount, getTicket)
  .patch(authenticateAccount, updateValidatorMiddleware, auditLogMiddleware("Ticket"), updateTicket)
  .delete(
    authenticateAccount,
    deleteValidatorMiddleware,
    auditLogMiddleware("Ticket"),
    deleteTicket
  );

export default ticketRoutes;
