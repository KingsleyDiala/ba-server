import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

// ============================================================
// Types
// ============================================================

const slideInclude: Prisma.WebsiteCarouselSlideInclude = {
  image: { select: { id: true, url: true, original_name: true } },
};

export type CreateCarouselSlideData = {
  language: string;
  title: string;
  subtitle?: string | null;
  image_id: string;
  sort_order?: number;
  is_active?: boolean;
};

export type UpdateCarouselSlideData = Partial<CreateCarouselSlideData>;

// ============================================================
// Public
// ============================================================

async function getActiveSlides(language: string) {
  return prisma.websiteCarouselSlide.findMany({
    where: { language, is_active: true, deleted_at: null },
    include: {
      image: { select: { id: true, url: true, original_name: true } },
    },
    orderBy: { sort_order: "asc" },
  });
}

// ============================================================
// Admin CRUD
// ============================================================

async function getAllSlides(language?: string) {
  return prisma.websiteCarouselSlide.findMany({
    where: {
      deleted_at: null,
      ...(language ? { language } : {}),
    },
    include: slideInclude,
    orderBy: [{ language: "asc" }, { sort_order: "asc" }],
  });
}

async function getSlide(id: string) {
  const slide = await prisma.websiteCarouselSlide.findFirst({
    where: { id, deleted_at: null },
    include: slideInclude,
  });
  if (!slide) throw new NotFoundError("Carousel slide not found");
  return slide;
}

async function createSlide(data: CreateCarouselSlideData) {
  return prisma.websiteCarouselSlide.create({
    data: {
      language: data.language,
      title: data.title,
      subtitle: data.subtitle ?? null,
      image_id: data.image_id,
      sort_order: data.sort_order ?? 0,
      is_active: data.is_active ?? true,
    },
    include: slideInclude,
  });
}

async function updateSlide(id: string, data: UpdateCarouselSlideData) {
  const existing = await prisma.websiteCarouselSlide.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) throw new NotFoundError("Carousel slide not found");

  return prisma.websiteCarouselSlide.update({
    where: { id },
    data,
    include: slideInclude,
  });
}

async function deleteSlide(id: string) {
  const existing = await prisma.websiteCarouselSlide.findFirst({
    where: { id, deleted_at: null },
  });
  if (!existing) throw new NotFoundError("Carousel slide not found");

  return prisma.websiteCarouselSlide.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

async function reorderSlides(ids: string[]) {
  const updates = ids.map((id, index) =>
    prisma.websiteCarouselSlide.update({
      where: { id },
      data: { sort_order: index },
    })
  );
  return prisma.$transaction(updates);
}

export {
  getActiveSlides,
  getAllSlides,
  getSlide,
  createSlide,
  updateSlide,
  deleteSlide,
  reorderSlides,
};
