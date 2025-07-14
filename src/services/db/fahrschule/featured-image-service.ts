import prisma from "../../../prismaClient.js";
import { BadRequestError } from "../../../middleware/appError.js";

export async function createFeaturedImageService({
  file_id,
}: {
  file_id: string;
}) {
  if (!file_id) throw new BadRequestError("file_id is required");
  return prisma.featuredImage.create({ data: { file_id } });
}

export async function getFeaturedImageService(id: string) {
  return prisma.featuredImage.findUnique({
    where: { id },
    include: { file: true },
  });
}

export async function listFeaturedImagesService() {
  return prisma.featuredImage.findMany({ include: { file: true } });
}

export async function updateFeaturedImageService(id: string, file_id: string) {
  return prisma.featuredImage.update({ where: { id }, data: { file_id } });
}

export async function deleteFeaturedImageService(id: string) {
  return prisma.featuredImage.delete({ where: { id } });
}
