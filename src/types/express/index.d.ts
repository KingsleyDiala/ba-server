import { UploadedFile } from "express-fileupload";

declare module "express-serve-static-core" {
  interface Request {
    files?: {
      [fieldname: string]: UploadedFile | UploadedFile[];
    };
  }
}
