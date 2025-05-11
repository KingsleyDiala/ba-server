import prisma from "../../../prismaClient.js";
import { Order } from "@prisma/client";

// Return all orders
async function getAllOrders() {
  try {
    const record = await prisma.order.findMany({
      where: { deleted_at: null },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting records from database!"
    );
  }
}

// Return single order
async function getOrder(id: string) {
  try {
    const record = await prisma.order.findUnique({
      where: { id: id, deleted_at: null },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting record from database!"
    );
  }
}

// Update order
async function updateOrder({ id, data }: { id: string; data: Order }) {
  try {
    const record = await prisma.order.update({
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

// Create new order
async function createOrder(data: Order) {
  try {
    const record = prisma.order.create({
      data: data,
    });

    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem creating new record on database!"
    );
  }
}

// Delete order
async function deleteOrders(ids: string[]): Promise<boolean> {
  try {
    await prisma.order.updateMany({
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

// Check order exist
async function checkOrderExist(id: string): Promise<boolean> {
  try {
    const record = await prisma.order.findUnique({
      where: { id: id },
    });

    return record ? true : false;
  } catch (error) {
    throw new Error("Prisma encountered a problem checking if user exists!");
  }
}

export {
  getAllOrders,
  getOrder,
  createOrder,
  updateOrder,
  deleteOrders,
  checkOrderExist,
};
