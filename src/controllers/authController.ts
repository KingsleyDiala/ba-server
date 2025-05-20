import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import bcrypt from "bcrypt";
import {
  getUserService,
  createUserService,
  checkUserExist,
  updateUserService,
} from "../services/db/auth/userService.js";
import { Request } from "express";
import { User, UserStatus } from "@prisma/client";
import { generateUniqueNumericalID } from "../services/db/auxFunctions.js";
import generateToken from "../utils/generateToken.js";
import { sendResetPasswordEmail } from "../utils/sendGrid.js";
import {
  updateTokenRecord,
  getTokenRecord,
} from "../services/db/auth/index.js";
import { convertKeysToCamelCase } from "../utils/convertKeysToCamelCase.js";
import {
  BadRequestError,
  ConflictError,
  InternalServerError,
  UnauthorizedError,
} from "../../src/middleware/appError.js";
import { isFuture } from "date-fns";
import { GetUserAuthInfoRequest } from "src/middleware/authMiddleware.js";

// types
interface CustomRequest extends Request {
  user?: User;
  token?: string;
}

// @desc        Auth user/set token
// route        POST api/v1/auth/login
// @access      Public
const authUser: RequestHandler = asyncHandler(
  async (req: GetUserAuthInfoRequest, res, next) => {
    try {
      const { email, password } = req.body;

      // Make sure there credentials are given
      if (!email || !password) {
        throw new BadRequestError("Missing credentials");
      }

      // check that user exist
      const userExist = await checkUserExist({ email: email });

      // Authentication forbidden if email doesn't exit
      if (!userExist) {
        throw new UnauthorizedError("Invalid email or password");
      }

      const user: User = await getUserService({ email: email });

      // Check that user is not locked out
      if (
        isFuture(user.active_since) ||
        user.archived_at ||
        user.status === UserStatus.AUSSTEHEND ||
        user.status === UserStatus.DEAKTIVIERT
      ) {
        throw new UnauthorizedError("Invalid email or password");
      }

      const comparePassword = user.temporary_password
        ? bcrypt.compare(password, user.temporary_password)
        : await bcrypt.compare(password, user.password);

      // Generate token
      if (comparePassword) {
        const token: string = generateToken(res, user.id);
        // Remove password from user object
        const userWithoutPassword = (({
          password,
          deleted_at,
          created_at,
          ...rest
        }) => rest)(user);
        const data = { ...userWithoutPassword, api_token: token };

        req.user = user;

        res.status(200).json(convertKeysToCamelCase(data));
      } else {
        throw new UnauthorizedError("Invalid email or password");
      }
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Register user
// route        POST api/v1/auth/register
// @access      Private
const registerUser: RequestHandler = asyncHandler(
  async (req: CustomRequest, res, next) => {
    try {
      const { email, password }: User = req.body;

      // Check that body is present
      if (!req.body) {
        throw new BadRequestError("No data provided!");
      }

      const userExists = await checkUserExist({ email: email });

      // check that user doesn't exist in database
      if (userExists) {
        throw new ConflictError("Benutzer existiert bereits!");
      }

      // generate new id
      let userID: string;
      let checkIDTaken: boolean = true;

      // Generate new id if id already assigned to a user.
      while (checkIDTaken) {
        userID = generateUniqueNumericalID(10);
        checkIDTaken = await checkUserExist({ id: userID });
        if (!checkIDTaken) {
          break;
        }
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      const data: User = {
        ...req.body,
        id: userID,
        password: hashedPassword,
      };

      const user = await createUserService(data);

      // Remove password from user object
      const userWithoutPassword = (({ password, ...rest }) => rest)(user);
      delete userWithoutPassword.deleted_at;

      res.status(201).json(userWithoutPassword);
    } catch (error) {
      next(error);
    }
  }
);

// FORGOT PASSWORD
// @desc        Forgot password
// route        POST api/v1/auth/forgot-password
// @access      Private
const forgotPassword: RequestHandler = asyncHandler(
  async (req: CustomRequest, res, next) => {
    try {
      const { email }: { email: string } = req.body;

      // Check that body is provided
      if (!email) {
        throw new BadRequestError("No data provided!");
      }

      const userExists = await checkUserExist({ email: email });

      // check that user doesn't exist in database
      if (!userExists) {
        throw new BadRequestError("User doesn't exists!");
      }

      // Send reset password email
      const response = await sendResetPasswordEmail({
        to: `${email}`,
        from: "k.diala@kingstine.com",
        subject: "Passwort zurücksetzen",
      });

      if (response[0].statusCode !== 202) {
        throw new InternalServerError("Error sending email!");
      }

      res.status(200).json({
        message: "Prüfe deine E-Mail, um dein Passwort zurückzusetzen!",
      });
    } catch (error) {
      next(error);
    }
  }
);

// RESET PASSWORD
// @desc        Reset user password
// route        POST api/v1/auth/reset-password
// @access      Private
const resetPassword: RequestHandler = asyncHandler(
  async (req: CustomRequest, res, next) => {
    try {
      const { new_password, current_password } = req.body;

      // Check that body is present
      if (!req.body) {
        throw new BadRequestError("No data provided!");
      }

      // compare current password
      if (current_password) {
        const comparePassword = await bcrypt.compare(
          current_password,
          req.user.password
        );

        if (!comparePassword) {
          throw new UnauthorizedError("Das aktuelle Passwort ist ungültig.");
        }
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(new_password, 10);

      const data = {
        password: hashedPassword,
        temporary_password: null,
      };

      const user = await updateUserService(req.user?.id, data);
      // Delete password from user object
      delete user.password;

      if (!current_password) {
        // Remove token from database
        await updateTokenRecord({ token: req.token });
      }

      res.status(201).json(user);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Validate user token
// route        POST api/v1/auth/token/validate
// @access      public
const validateToken: RequestHandler = asyncHandler(
  async (req: CustomRequest, res, next) => {
    try {
      const { token } = req.body;

      // Check for token
      if (!token) {
        throw new BadRequestError("No token provided!");
      }

      // Check if token exists
      const tokenRecord = await getTokenRecord(token);
      if (!tokenRecord) {
        throw new UnauthorizedError("Token is invalid!");
      }

      // Check if token is expired
      if (tokenRecord.expires < new Date()) {
        throw new UnauthorizedError("Expired Token!");
      }

      res.status(200).json({ message: "Token is valid!" });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Logout user/destroy token
// route        POST api/v1/auth/logout
// @access      private
// @ts-ignore
const logoutUser: RequestHandler = asyncHandler(async (req, res) => {
  res.cookie("jwt", "", {
    expires: new Date(0),
    httpOnly: true,
  });

  res.status(200).json({ message: "User Logged out!" });
});

export {
  registerUser,
  logoutUser,
  authUser,
  resetPassword,
  forgotPassword,
  validateToken,
};
