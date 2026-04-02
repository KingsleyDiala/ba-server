import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

const contentInclude: Prisma.WebsiteContentBlockInclude = {
  image: true,
};

export type UpsertContentData = {
  page: string;
  section: string;
  language: string;
  content: Record<string, unknown>;
  image_id?: string | null;
  sort_order?: number;
};

/**
 * Get published content blocks for a page/language (public website)
 */
async function getPublishedContentBlocks(
  page: string,
  language: string,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  return client.websiteContentBlock.findMany({
    where: {
      page,
      language,
      status: "PUBLISHED",
      deleted_at: null,
    },
    include: contentInclude,
    orderBy: { sort_order: "asc" },
  });
}

/**
 * Get all content blocks for a page/language (admin — includes drafts)
 */
async function getAllContentBlocks(page: string, language: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteContentBlock.findMany({
    where: {
      page,
      language,
      deleted_at: null,
    },
    include: contentInclude,
    orderBy: { sort_order: "asc" },
  });
}

/**
 * Create or update a content block (upsert by page+section+language)
 */
async function upsertContentBlock(data: UpsertContentData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const result = await client.websiteContentBlock.upsert({
    where: {
      page_section_language: {
        page: data.page,
        section: data.section,
        language: data.language,
      },
    },
    create: {
      page: data.page,
      section: data.section,
      language: data.language,
      content: data.content as Prisma.InputJsonValue,
      image_id: data.image_id ?? null,
      sort_order: data.sort_order ?? 0,
      status: "PUBLISHED",
      published_at: new Date(),
    },
    update: {
      content: data.content as Prisma.InputJsonValue,
      image_id: data.image_id ?? null,
      sort_order: data.sort_order ?? 0,
      status: "PUBLISHED",
      published_at: new Date(),
    },
    include: contentInclude,
  });

  // Sync image across all language variants of this page+section
  // (images are language-independent — same photo for all locales)
  if (data.image_id !== undefined) {
    await client.websiteContentBlock.updateMany({
      where: {
        page: data.page,
        section: data.section,
        language: { not: data.language },
        deleted_at: null,
      },
      data: {
        image_id: data.image_id ?? null,
      },
    });
  }

  return result;
}

/**
 * Publish a content block
 */
async function publishContentBlock(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteContentBlock.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Content block not found");
  }

  return client.websiteContentBlock.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      published_at: new Date(),
    },
    include: contentInclude,
  });
}

/**
 * Unpublish a content block (revert to draft)
 */
async function unpublishContentBlock(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteContentBlock.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Content block not found");
  }

  return client.websiteContentBlock.update({
    where: { id },
    data: { status: "DRAFT" },
    include: contentInclude,
  });
}

/**
 * Soft delete a content block
 */
async function deleteContentBlock(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteContentBlock.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Content block not found");
  }

  return client.websiteContentBlock.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

export {
  getPublishedContentBlocks,
  getAllContentBlocks,
  upsertContentBlock,
  publishContentBlock,
  unpublishContentBlock,
  deleteContentBlock,
};
