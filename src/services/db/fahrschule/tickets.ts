import prisma from "../../../prismaClient.js";
import { Ticket, Prisma } from "@prisma/client";

// Return all Tickets
async function getAllTickets(tx?: Prisma.TransactionClient) {
  try {
    const client = tx || prisma;
    const record = await client.ticket.findMany({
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
async function getTicket(id: string, tx?: Prisma.TransactionClient) {
  try {
    const client = tx || prisma;
    const record = await client.ticket.findMany({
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
async function updateTicket(data: Ticket, tx?: Prisma.TransactionClient) {
  const { id }: { id: string } = data;
  try {
    const client = tx || prisma;
    const record = await client.ticket.update({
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
async function createTicket(data: Ticket, tx?: Prisma.TransactionClient) {
  try {
    const client = tx || prisma;
    const record = client.ticket.create({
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
async function deleteTickets(
  ids: string[],
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  try {
    const client = tx || prisma;
    await client.ticket.updateMany({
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
async function checkTicketExist(
  id: string,
  tx?: Prisma.TransactionClient
): Promise<boolean> {
  try {
    const client = tx || prisma;
    const record = await client.ticket.findUnique({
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
