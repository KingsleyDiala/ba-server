import { NextFunction, Request, Response } from "express";

const validateExactFields =
  (allowedFields: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    const receivedFields = Object.keys(req.body);
    const unknownFields = receivedFields.filter(
      (field) => !allowedFields.includes(field)
    );

    if (unknownFields.length > 0) {
      return res.status(400).json({
        message: `Unknown fields: ${unknownFields.join(", ")}`,
      });
    }
    next();
  };

export const validateExactQueryFields =
  (allowedFields: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    const receivedFields = Object.keys(req.query);
    const unknownFields = receivedFields.filter(
      (field) => !allowedFields.includes(field)
    );

    if (unknownFields.length > 0) {
      return res.status(400).json({
        message: `Unknown fields: ${unknownFields.join(", ")}`,
      });
    }
    next();
  };

export default validateExactFields;
