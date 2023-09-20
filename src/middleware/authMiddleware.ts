import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { getRecord } from "../helper/api/db.js";
import { Request } from "express";


interface GetUserAuthInfoRequest extends Request {
  user: object,
};
const protect = expressAsyncHandler(async (req: GetUserAuthInfoRequest, res, next) => {
  let token: string;

  token = req.cookies.jwt;

  if (token) {
    try {
      const decoded: any = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await getRecord({ argument: decoded.userId, table_name: 'users', column_name: 'id' })
      
      next();
    } catch (error) {
      res.status(401);
      throw new Error('Not authorized. Invalid Token.')
    }

  } else {
    res.status(401);
    throw new Error(" Not authorized. No Token.");
  }
});

export { protect };