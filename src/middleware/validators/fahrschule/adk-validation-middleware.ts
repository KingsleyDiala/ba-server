import { z } from "zod";
import { AdkStage } from "@prisma/client";

// =============================================================================
// Shared Schemas
// =============================================================================

const uuidSchema = z.string().uuid("Must be a valid UUID");

const adkStageEnum = z.nativeEnum(AdkStage, {
  errorMap: () => ({
    message: `Stage must be one of: ${Object.values(AdkStage).join(", ")}`,
  }),
});

// =============================================================================
// Curriculum Schemas
// =============================================================================

/** POST /curriculum — create a custom topic */
export const createTopicBodySchema = z.object({
  stage: adkStageEnum,
  name_de: z
    .string()
    .min(1, "name_de is required")
    .max(500, "name_de must be at most 500 characters"),
  name_en: z.string().max(500, "name_en must be at most 500 characters").optional(),
  description_de: z.string().optional(),
  description_en: z.string().optional(),
  topic_number: z.number().int("topic_number must be an integer"),
  is_grundfahraufgabe: z.boolean(),
  applicable_classes: z.array(z.string()).optional(),
});

/** PUT/PATCH /curriculum/:topicId — update a custom topic */
export const updateTopicBodySchema = z.object({
  stage: adkStageEnum.optional(),
  name_de: z
    .string()
    .min(1, "name_de is required")
    .max(500, "name_de must be at most 500 characters")
    .optional(),
  name_en: z.string().max(500, "name_en must be at most 500 characters").optional(),
  description_de: z.string().optional(),
  description_en: z.string().optional(),
  topic_number: z.number().int("topic_number must be an integer").optional(),
  is_grundfahraufgabe: z.boolean().optional(),
  applicable_classes: z.array(z.string()).optional(),
});

export const topicIdParamsSchema = z.object({
  topicId: uuidSchema,
});

// =============================================================================
// Rating Schemas
// =============================================================================

const ratingItemSchema = z.object({
  topic_id: uuidSchema,
  rating: z
    .number()
    .int("Rating must be an integer")
    .min(1, "Rating must be at least 1")
    .max(5, "Rating must be at most 5"),
  note: z.string().max(1000, "Note must be at most 1000 characters").optional(),
});

/** POST /appointments/:appointmentId/ratings — batch create ratings */
export const createRatingsBodySchema = z.object({
  student_id: z.string().min(1, "Student ID is required"),
  class_id: uuidSchema,
  ratings: z.array(ratingItemSchema).min(1, "At least one rating is required"),
});

/** PATCH /ratings/:ratingId — update a single rating */
export const updateRatingBodySchema = z.object({
  rating: z
    .number()
    .int("Rating must be an integer")
    .min(1, "Rating must be at least 1")
    .max(5, "Rating must be at most 5")
    .optional(),
  note: z.string().max(1000, "Note must be at most 1000 characters").optional(),
});

export const appointmentIdParamsSchema = z.object({
  appointmentId: uuidSchema,
});

export const ratingIdParamsSchema = z.object({
  ratingId: uuidSchema,
});
