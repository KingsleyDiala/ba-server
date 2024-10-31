import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { getUser } from "../services/db/auth/users.js";
import { Request } from "express";
import { User } from "@prisma/client";
import { getTokenRecord } from "../services/db/auth/index.js";
import { PasswordResetToken } from "@prisma/client";

export interface GetUserAuthInfoRequest extends Request {
  user: User;
  token?: string;
}
const protect = expressAsyncHandler(
  async (req: GetUserAuthInfoRequest, res, next) => {
    let token: string;

    // token = req.cookies.jwt;
    //token = req.headers.authorization.split(" ")[1];

    if (req.cookies.jwt) {
      token = req.cookies.jwt;
    }
    if (req.headers.authorization) {
      token = req.headers.authorization.split(" ")[1];
    }

    const now = Date.now();

    if (token) {
      try {
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET);

        if (decoded.exp > now) {
          res.status(401).json({ message: "Not authorized. Expired Token." });
        }

        const user = await getUser({ id: decoded.userId });

        req.user = user[0];

        next();
      } catch (error) {
        res.status(401).json({ message: "Not authorized. Invalid Token." });
      }
    } else {
      res.status(401).json({ message: "Not authorized. No Token." });
    }
  }
);

const resetPasswordMiddleware = expressAsyncHandler(
  async (req: GetUserAuthInfoRequest, res, next) => {
    let token: string;

    // get the token from the token variable in header if present
    token = req.headers.authorization.split(" ")[1];

    if (token) {
      try {
        // Check if token is valid
        const decoded: PasswordResetToken = await getTokenRecord(token);

        if (!decoded) {
          res.status(401).json({ message: "Token is invalid!" });
        }

        const tokenAgeInMinutes: number =
          (Date.now() - Number(decoded.created_at)) / (1000 * 60);

        if (tokenAgeInMinutes > 5 || decoded.is_used) {
          res.status(401).json({
            message:
              "Not authorized. Expired Token. Request new password again.",
          });
        }

        const user = await getUser({ id: decoded.user_id });

        req.user = user[0];
        req.token = token;

        next();
      } catch (error) {
        res.status(401).json({ message: "Not authorized. Invalid Token." });
        console.log(error);
      }
    } else {
      res.status(401).json({ message: "Not authorized. No Token." });
    }
  }
);

export { protect, resetPasswordMiddleware };
