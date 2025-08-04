import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { getUserService } from "@/services/db/auth/userService.js";
import { Request } from "express";
import { User } from "@prisma/client";
import { getTokenRecord } from "@/services/db/auth/index.js";
import { UnauthorizedError } from "./appError.js";
import { env } from "@/config/env.js";

export interface GetUserAuthInfoRequest extends Request {
  user: User;
  token?: string;
}

const protect = expressAsyncHandler(
  async (req: GetUserAuthInfoRequest, _, next) => {
    let token: string | undefined;

    // Extract token from cookies or Authorization header
    if (req.cookies?.jwt) {
      token = req.cookies.jwt;
    } else if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      throw new UnauthorizedError("Not authorized. No Token.");
    }

    try {
      // Verify JWT
      const decoded = jwt.verify(token, env.JWT_SECRET!) as any;

      // Check if token is expired
      if (decoded.exp && decoded.exp * 1000 < Date.now()) {
        throw new UnauthorizedError("Not authorized. Expired Token.");
      }

      // Fetch user
      const user = await getUserService({ id: decoded.userId });
      if (!user) {
        throw new UnauthorizedError("Not authorized. User not found.");
      }

      req.user = user;
      next();
    } catch (error) {
      throw new UnauthorizedError("Not authorized. Invalid Token.");
    }
  }
);

const resetPasswordMiddleware = expressAsyncHandler(
  async (req: GetUserAuthInfoRequest, _, next) => {
    let token: string | undefined;

    // Extract token from Authorization header
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      throw new UnauthorizedError("Not authorized. No Token.");
    }

    try {
      // Fetch verification token
      const tokenRecord = await getTokenRecord(token);
      if (!tokenRecord) {
        // If no token record is found, validate the token to see if valid
        // Verify JWT
        const decoded = jwt.verify(token, env.JWT_SECRET!) as any;

        // Check if token is expired
        if (decoded.exp && decoded.exp * 1000 < Date.now()) {
          throw new UnauthorizedError("Not authorized. Expired Token.");
        }

        // Fetch user
        const user = await getUserService({ id: decoded.userId });
        if (!user) {
          throw new UnauthorizedError("Not authorized. User not found.");
        }

        req.user = user;
        return next();
      }

      // Check if token is expired
      if (tokenRecord.expires < new Date()) {
        throw new UnauthorizedError(
          "Not authorized. Expired Token. Request new password again."
        );
      }

      // Fetch user
      const user = await getUserService({ id: tokenRecord.user_id });
      if (!user) {
        throw new UnauthorizedError("Not authorized. User not found.");
      }

      req.user = user;
      req.token = token;
      next();
    } catch (error) {
      throw new UnauthorizedError("Not authorized. Invalid Token.");
    }
  }
);

export { protect, resetPasswordMiddleware };
