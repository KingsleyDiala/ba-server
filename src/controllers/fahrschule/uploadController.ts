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
  id: number;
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

export { getImages, registerImage, updateImage };
