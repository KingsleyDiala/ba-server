import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

export type UpsertLegalPageData = {
  slug: string;
  language: string;
  title: string;
  content: string;
};

/**
 * Get a published legal page by slug and language (public website)
 */
async function getPublishedLegalPage(
  slug: string,
  language: string,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  return client.websiteLegalPage.findFirst({
    where: {
      slug,
      language,
      status: "PUBLISHED",
      deleted_at: null,
    },
  });
}

/**
 * Get a legal page by slug and language (admin — any status)
 */
async function getLegalPage(slug: string, language: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteLegalPage.findFirst({
    where: {
      slug,
      language,
      deleted_at: null,
    },
  });
}

/**
 * Get all legal pages (admin)
 */
async function getAllLegalPages(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteLegalPage.findMany({
    where: { deleted_at: null },
    orderBy: [{ slug: "asc" }, { language: "asc" }],
  });
}

/**
 * Create or update a legal page (upsert by slug+language)
 */
async function upsertLegalPage(data: UpsertLegalPageData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteLegalPage.upsert({
    where: {
      slug_language: {
        slug: data.slug,
        language: data.language,
      },
    },
    create: {
      slug: data.slug,
      language: data.language,
      title: data.title,
      content: data.content,
      status: "PUBLISHED",
      published_at: new Date(),
    },
    update: {
      title: data.title,
      content: data.content,
      status: "PUBLISHED",
      published_at: new Date(),
    },
  });
}

/**
 * Publish a legal page
 */
async function publishLegalPage(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteLegalPage.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Legal page not found");
  }

  return client.websiteLegalPage.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      published_at: new Date(),
    },
  });
}

/**
 * Soft delete a legal page
 */
async function deleteLegalPage(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteLegalPage.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Legal page not found");
  }

  return client.websiteLegalPage.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

export {
  getPublishedLegalPage,
  getLegalPage,
  getAllLegalPages,
  upsertLegalPage,
  publishLegalPage,
  deleteLegalPage,
};
