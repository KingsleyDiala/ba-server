import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { getUserService } from "../services/db/auth/userService.js";
import { Request } from "express";
import { User } from "@prisma/client";
import { getTokenRecord } from "../services/db/auth/index.js";

export interface GetUserAuthInfoRequest extends Request {
  user: User;
  token?: string;
}

const protect = expressAsyncHandler(
  async (req: GetUserAuthInfoRequest, res, next) => {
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
      res.status(401).json({ message: "Not authorized. No Token." });
      return;
    }

    try {
      // Verify JWT
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;

      // Check if token is expired
      if (decoded.exp && decoded.exp * 1000 < Date.now()) {
        res.status(401).json({ message: "Not authorized. Expired Token." });
        return;
      }

      // Fetch user
      const user = await getUserService({ id: decoded.userId });
      if (!user) {
        res.status(401).json({ message: "Not authorized. User not found." });
        return;
      }

      req.user = user;
      next();
    } catch (error) {
      res.status(401).json({ message: "Not authorized. Invalid Token." });
    }
  }
);

const resetPasswordMiddleware = expressAsyncHandler(
  async (req: GetUserAuthInfoRequest, res, next) => {
    let token: string | undefined;

    // Extract token from Authorization header
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      res.status(401).json({ message: "Not authorized. No Token." });
      return;
    }

    try {
      // Fetch verification token
      const tokenRecord = await getTokenRecord(token);
      if (!tokenRecord) {
        res.status(401).json({ message: "Not authorized. Invalid Token." });
        return;
      }

      // Check if token is expired
      if (tokenRecord.expires < new Date()) {
        res.status(401).json({
          message: "Not authorized. Expired Token. Request new password again.",
        });
        return;
      }

      // Fetch user
      const user = await getUserService({ id: tokenRecord.user_id });
      if (!user) {
        res.status(401).json({ message: "Not authorized. User not found." });
        return;
      }

      req.user = user;
      req.token = token;
      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ message: "Not authorized. Invalid Token." });
    }
  }
);

export { protect, resetPasswordMiddleware };
