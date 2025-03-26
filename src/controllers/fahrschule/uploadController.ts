import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Request body interface for creating and updating a Price List
interface ICreateImageBody {
  file_name: string;
  file_type: string;
  file_size: number;
  url: string;
  app_url?: string;
  file_hash?: string;
}

// @desc Get all images
// @route GET api/v1/fahrschule/upload/image
// @access Private
const getImages: RequestHandler = asyncHandler(async (_, res) => {
  const records = await prisma.image.findMany({ where: { deleted_at: null } });
  res.status(200).json(records);
});

// @desc Store new image metadata
// @route POST api/v1/fahrschule/upload/image
// @access Public
const registerImage: RequestHandler<{}, {}, ICreateImageBody> = asyncHandler(
  async (req, res) => {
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
const updateImage: RequestHandler<{}, {}, IUpdateImageBody> = asyncHandler(
  async (req, res) => {
    const payload = req.body;

    const Image = await prisma.image.update({
      where: { id: payload.id },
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

    res.status(201).json(Image);
  }
);

interface IDeleteImagesBody {
  ids: string[]; // Array of image IDs to delete
  urls?: string[];
}

// @desc Delete multiple images
// @route DELETE api/v1/fahrschule/upload/images/delete
// @access Public
const deleteImages: RequestHandler<{}, {}, IDeleteImagesBody> = asyncHandler(
  async (req, res) => {
    const { ids, urls } = req.body;

    if ((!ids || ids.length === 0) && (!urls || urls.length === 0)) {
      res.status(400).json({
        message: "You must provide either an array of IDs or an array of URLs.",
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
  }
);

export { getImages, registerImage, updateImage, deleteImages };
