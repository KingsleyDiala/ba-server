import prisma from "../../../prismaClient.js";
import { Ticket } from "@prisma/client";

// Return all Tickets
async function getAllTickets() {
  try {
    const record = await prisma.ticket.findMany({
      where: { deleted_at: null },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting records from database!"
    );
  }
}

// Return single ticket
async function getTicket(id: string) {
  try {
    const record = await prisma.ticket.findMany({
      where: { OR: [{ id: id }], deleted_at: null },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting record from database!"
    );
  }
}

// Update ticket
async function updateTicket(data: Ticket) {
  const { id }: { id: string } = data;
  try {
    const record = await prisma.ticket.update({
      where: { id: id },
      data: data,
    });

    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while updating record in database!"
    );
  }
}

// Create new ticket
async function createTicket(data: Ticket) {
  try {
    const record = prisma.ticket.create({
      data: data,
    });

    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem creating new record on database!"
    );
  }
}

// Delete ticket
async function deleteTickets(ids: string[]): Promise<boolean> {
  try {
    await prisma.ticket.updateMany({
      where: { id: { in: ids } },
      data: { deleted_at: new Date() },
    });
    return true;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem deleting record/s from database"
    );
  }
}

// Check ticket exist
async function checkTicketExist(id: string): Promise<boolean> {
  try {
    const record = await prisma.ticket.findUnique({
      where: { id: id },
    });

    return record ? true : false;
  } catch (error) {
    throw new Error("Prisma encountered a problem checking if user exists!");
  }
}

export {
  getAllTickets,
  getTicket,
  createTicket,
  updateTicket,
  deleteTickets,
  checkTicketExist,
};
