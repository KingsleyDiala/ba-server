import { UploadedFile } from "express-fileupload";
import { Account, User } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      files?: {
        [fieldname: string]: UploadedFile | UploadedFile[];
      };
      // Authentication-related properties - flexible types to support all controllers
      user?:
        | {
            id: string;
            email?: string;
            entity_type?: string;
            entity_id?: string;
            accountId?: string;
            // Allow any additional properties for compatibility with existing controllers
            [key: string]: any;
          }
        | User;
      account?:
        | {
            id: string;
            email?: string;
            entity_type?: string;
            entity_id?: string;
            is_active?: boolean;
            email_verified?: boolean;
            // Allow any additional properties for compatibility with existing controllers
            [key: string]: any;
          }
        | Account;
      session?: any;
      token?: string;
      // NextAuth-related properties (for compatibility)
      isNextAuthRequest?: boolean;
      accessToken?: string;
      userAccount?: {
        id: string;
        email: string;
      };
    }
  }
}
