import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import prisma from "../../../src/prismaClient.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../../src/middleware/appError.js";

// Request body interface for creating and updating a Price List
interface ICreateImageBody {
  file_name: string;
  file_type: string;
  file_size: number;
  url: string;
  app_url?: string;
  file_hash?: string;
}

// @desc Get all images with optional filters
// @route GET api/v1/fahrschule/upload/image
// @access Private
const getImages: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const {
      file_name,
      file_type,
      is_featured,
      created_at_from,
      created_at_to,
      updated_at_from,
      updated_at_to,
    } = req.query;

    const createdAt: Record<string, Date> = {};
    if (created_at_from) createdAt.gte = new Date(String(created_at_from));
    if (created_at_to) createdAt.lte = new Date(String(created_at_to));

    const where = {
      deleted_at: null,
      ...(file_name && {
        file_name: {
          contains: String(file_name),
          mode: "insensitive" as const,
        },
      }),
      ...(file_type && { file_type: String(file_type) }),
      ...(is_featured && { is_featured: is_featured === "true" }),
      ...(Object.keys(createdAt).length && { created_at: createdAt }),
      ...(updated_at_from && {
        updated_at: { gte: new Date(String(updated_at_from)) },
      }),
      ...(updated_at_to && {
        updated_at: { lte: new Date(String(updated_at_to)) },
      }),
    };

    const records = await prisma.image.findMany({ where });
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

// @desc Store new image metadata
// @route POST api/v1/fahrschule/upload/image
// @access Public
const registerImage: RequestHandler<{}, {}, ICreateImageBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const payload = req.body;

      const Image = await prisma.image.create({
        data: {
          file_name: payload.file_name,
          file_size: payload.file_size,
          file_type: payload.file_type,
          url: payload.url,
          app_url: payload.app_url,
          file_hash: payload.file_hash,
        },
      });

      res.status(201).json(Image);
    } catch (error) {
      next(error);
    }
  }
);

interface IUpdateImageBody {
  file_name: string;
  file_type?: string;
  file_size?: number;
  url?: string;
  app_url?: string;
  file_hash?: string;
  id: string;
  deleted_at?: string;
  archived_at?: string;
}
// @desc update image
// @route Patch api/v1/fahrschule/upload/image
// @access Public
const updateImage: RequestHandler<{ id: string }, {}, IUpdateImageBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const payload = req.body;
      const { id } = req.params;

      if (!payload) throw new BadRequestError("Empty payload.");

      const image = await prisma.image.findUnique({
        where: { id, deleted_at: null },
      });

      if (!image) {
        throw new NotFoundError(`Invalid image id: ${id}`);
      }

      const Image = await prisma.image.update({
        where: { id },
        data: {
          file_name: payload.file_name || undefined,
          file_size: payload.file_size || undefined,
          file_type: payload.file_type || undefined,
          url: payload.url || undefined,
          deleted_at: payload.deleted_at || undefined,
          archived_at: payload.archived_at || undefined,
          app_url: payload.app_url || undefined,
          file_hash: payload.file_hash || undefined,
        },
      });

      res.status(200).json(Image);
    } catch (error) {
      if (error.code === "P2002") {
        // Prisma unique constraint error
        throw new ConflictError(
          "Unique constraint failed on the fields: (`file_name`)"
        );
      }
      next(error);
    }
  });

interface IDeleteImagesBody {
  ids: string[]; // Array of image IDs to delete
  urls?: string[];
}

// @desc Delete multiple images
// @route DELETE api/v1/fahrschule/upload/images/delete
// @access Public
const deleteImages: RequestHandler<{}, {}, IDeleteImagesBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const { ids, urls } = req.body;

      if ((!ids || ids.length === 0) && (!urls || urls.length === 0)) {
        res.status(400).json({
          message:
            "You must provide either an array of IDs or an array of URLs.",
        });
      }

      let column: "id" | "url";
      let values: number[] | string[];

      if (ids && ids.length > 0) {
        column = "id";
        values = ids;
      } else {
        column = "url";
        values = urls!;
      }

      const existingImages = await prisma.image.findMany({
        where: {
          [column]: { in: values },
        },
      });

      if (existingImages.length !== values.length) {
        const missingItems =
          column === "id"
            ? (values as string[]).filter(
                (value) => !existingImages.some((image) => image.id === value)
              )
            : (values as string[]).filter(
                (value) => !existingImages.some((image) => image.url === value)
              );

        res.status(404).json({
          message: `Some ${column === "id" ? "IDs" : "URLs"} were not found.`,
          missingItems,
        });
      }

      await prisma.image.deleteMany({
        where: {
          [column]: { in: values },
        },
      });

      res.status(200).json({
        message: "Images deleted successfully.",
        deleted: values,
      });
    } catch (error) {
      next(error);
    }
  }
);

export { getImages, registerImage, updateImage, deleteImages };
