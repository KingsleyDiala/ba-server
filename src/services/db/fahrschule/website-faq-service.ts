import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

export type CreateFaqData = {
  category: string;
  language: string;
  question: string;
  answer: string;
  sort_order?: number;
  is_active?: boolean;
};

export type UpdateFaqData = Partial<CreateFaqData>;

/**
 * Get published FAQs for public website (active, not deleted, ordered)
 */
async function getPublishedFaqs(
  language: string,
  category?: string,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  const where: Prisma.WebsiteFaqWhereInput = {
    language,
    is_active: true,
    deleted_at: null,
  };

  if (category) {
    where.category = category;
  }

  return client.websiteFaq.findMany({
    where,
    orderBy: [{ category: "asc" }, { sort_order: "asc" }],
  });
}

/**
 * Get all FAQs for admin (including inactive, excluding deleted)
 */
async function getAllFaqs(
  filters?: { language?: string; category?: string },
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  const where: Prisma.WebsiteFaqWhereInput = {
    deleted_at: null,
  };

  if (filters?.language) {
    // Handle both string and array (Express may parse as array)
    where.language = Array.isArray(filters.language) ? filters.language[0] : filters.language;
  }
  if (filters?.category) {
    where.category = Array.isArray(filters.category) ? filters.category[0] : filters.category;
  }

  return client.websiteFaq.findMany({
    where,
    orderBy: [{ category: "asc" }, { sort_order: "asc" }],
  });
}

/**
 * Create a new FAQ
 */
async function createFaq(data: CreateFaqData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteFaq.create({
    data: {
      category: data.category,
      language: data.language,
      question: data.question,
      answer: data.answer,
      sort_order: data.sort_order ?? 0,
      is_active: data.is_active ?? true,
    },
  });
}

/**
 * Update an existing FAQ
 */
async function updateFaq(id: string, data: UpdateFaqData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteFaq.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("FAQ not found");
  }

  return client.websiteFaq.update({
    where: { id },
    data,
  });
}

/**
 * Soft delete a FAQ
 */
async function deleteFaq(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteFaq.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("FAQ not found");
  }

  return client.websiteFaq.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

/**
 * Bulk reorder FAQs by setting sort_order based on array position
 */
async function reorderFaqs(ids: string[]) {
  const updates = ids.map((id, index) =>
    prisma.websiteFaq.update({
      where: { id },
      data: { sort_order: index },
    })
  );

  return prisma.$transaction(updates);
}

export { getPublishedFaqs, getAllFaqs, createFaq, updateFaq, deleteFaq, reorderFaqs };
