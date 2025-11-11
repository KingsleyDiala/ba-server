import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError } from "@/middleware/appError.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";

export async function createFeaturedImageService(
  { file_id }: { file_id: string },
  tx?: Prisma.TransactionClient
) {
  if (!file_id) {
    throw new BadRequestError(serviceMessages.validation.fieldsRequired("file_id"));
  }
  const client = tx || prisma;
  return client.featuredImage.create({ data: { file_id } });
}

export async function getFeaturedImageService(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.featuredImage.findUnique({
    where: { id },
    include: { file: true },
  });
}

export async function listFeaturedImagesService(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.featuredImage.findMany({ include: { file: true } });
}

export async function updateFeaturedImageService(
  id: string,
  file_id: string,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;
  return client.featuredImage.update({ where: { id }, data: { file_id } });
}

export async function deleteFeaturedImageService(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;
  return client.featuredImage.delete({ where: { id } });
}
