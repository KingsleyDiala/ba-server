import { z } from "zod";
import { Request, Response, NextFunction } from "express";
import { BadRequestError } from "../../../../src/middleware/appError.js";

const createFeaturedImageSchema = z.object({
  file_id: z.string().uuid({ message: "file_id must be a valid UUID" }),
});

const updateFeaturedImageSchema = z.object({
  file_id: z.string().uuid({ message: "file_id must be a valid UUID" }),
});

const idParamSchema = z.object({
  id: z.string().uuid({ message: "id must be a valid UUID" }),
});

export function validateCreateFeaturedImage(
  req: Request,
  _: Response,
  next: NextFunction
) {
  try {
    createFeaturedImageSchema.parse(req.body);
    next();
  } catch (err) {
    throw new BadRequestError(err.errors || err.message);
  }
}

export function validateUpdateFeaturedImage(
  req: Request,
  _: Response,
  next: NextFunction
) {
  try {
    updateFeaturedImageSchema.parse(req.body);
    next();
  } catch (err) {
    throw new BadRequestError(err.errors || err.message);
  }
}

export function validateFeaturedImageIdParam(
  req: Request,
  _: Response,
  next: NextFunction
) {
  try {
    idParamSchema.parse(req.params);
    next();
  } catch (err) {
    throw new BadRequestError(err.errors || err.message);
  }
}
