import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

const successStoryInclude: Prisma.WebsiteSuccessStoryInclude = {
  image: true,
};

export type CreateSuccessStoryData = {
  quote: string;
  class_name?: string | null;
  rating?: number | null;
  image_id: string;
  sort_order?: number;
  is_active?: boolean;
};

export type UpdateSuccessStoryData = Partial<CreateSuccessStoryData>;

/**
 * Get active success stories for public website
 */
async function getActiveSuccessStories(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteSuccessStory.findMany({
    where: {
      is_active: true,
      deleted_at: null,
    },
    include: successStoryInclude,
    orderBy: { sort_order: "asc" },
  });
}

/**
 * Get all success stories for admin (including inactive, excluding deleted)
 */
async function getAllSuccessStories(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteSuccessStory.findMany({
    where: {
      deleted_at: null,
    },
    include: successStoryInclude,
    orderBy: { sort_order: "asc" },
  });
}

/**
 * Create a new success story
 */
async function createSuccessStory(data: CreateSuccessStoryData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteSuccessStory.create({
    data: {
      quote: data.quote,
      class_name: data.class_name ?? null,
      rating: data.rating ?? null,
      image_id: data.image_id,
      is_active: data.is_active ?? true,
      sort_order: data.sort_order ?? 0,
    },
    include: successStoryInclude,
  });
}

/**
 * Update an existing success story
 */
async function updateSuccessStory(
  id: string,
  data: UpdateSuccessStoryData,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  const existing = await client.websiteSuccessStory.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Success story not found");
  }

  return client.websiteSuccessStory.update({
    where: { id },
    data,
    include: successStoryInclude,
  });
}

/**
 * Soft delete a success story
 */
async function deleteSuccessStory(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteSuccessStory.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Success story not found");
  }

  return client.websiteSuccessStory.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

export {
  getActiveSuccessStories,
  getAllSuccessStories,
  createSuccessStory,
  updateSuccessStory,
  deleteSuccessStory,
};
