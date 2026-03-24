import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

const testimonialInclude: Prisma.WebsiteTestimonialInclude = {
  image: true,
};

export type CreateTestimonialData = {
  name: string;
  language: string;
  content: string;
  rating?: number;
  image_id?: string | null;
  course_name?: string | null;
  is_active?: boolean;
  sort_order?: number;
};

export type UpdateTestimonialData = Partial<CreateTestimonialData>;

/**
 * Get active testimonials for public website
 */
async function getActiveTestimonials(language: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteTestimonial.findMany({
    where: {
      language,
      is_active: true,
      deleted_at: null,
    },
    include: testimonialInclude,
    orderBy: { sort_order: "asc" },
  });
}

/**
 * Get all testimonials for admin (including inactive, excluding deleted)
 */
async function getAllTestimonials(filters?: { language?: string }, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const where: Prisma.WebsiteTestimonialWhereInput = {
    deleted_at: null,
  };

  if (filters?.language) {
    where.language = filters.language;
  }

  return client.websiteTestimonial.findMany({
    where,
    include: testimonialInclude,
    orderBy: [{ language: "asc" }, { sort_order: "asc" }],
  });
}

/**
 * Create a new testimonial
 */
async function createTestimonial(data: CreateTestimonialData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteTestimonial.create({
    data: {
      name: data.name,
      language: data.language,
      content: data.content,
      rating: data.rating ?? 5,
      image_id: data.image_id ?? null,
      course_name: data.course_name ?? null,
      is_active: data.is_active ?? true,
      sort_order: data.sort_order ?? 0,
    },
    include: testimonialInclude,
  });
}

/**
 * Update an existing testimonial
 */
async function updateTestimonial(
  id: string,
  data: UpdateTestimonialData,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  const existing = await client.websiteTestimonial.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Testimonial not found");
  }

  return client.websiteTestimonial.update({
    where: { id },
    data,
    include: testimonialInclude,
  });
}

/**
 * Soft delete a testimonial
 */
async function deleteTestimonial(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteTestimonial.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Testimonial not found");
  }

  return client.websiteTestimonial.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

export {
  getActiveTestimonials,
  getAllTestimonials,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
};
