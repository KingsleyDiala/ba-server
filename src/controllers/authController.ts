import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import bcrypt from "bcrypt";
import {
  getUser as getSingleUser,
  createUser,
  checkUserExist,
  updateUser,
} from "../helper/db/auth/users.js";
import { Request } from "express";
import { User } from "@prisma/client";
import { generateUniqueNumericalID } from "../helper/db/auxFunctions.js";
import generateToken from "../utils/generateToken.js";
import { sendResetPasswordEmail } from "../utils/sendGrid.js";
import { updateTokenRecord, getTokenRecord } from "../helper/db/auth/index.js";
import { convertKeysToCamelCase } from "../utils/convertKeysToCamelCase.js";

// types
interface CustomRequest extends Request {
  user?: User;
  token?: string;
}

// @desc        Auth user/set token
// route        POST api/v1/auth/login
// @access      Public
const authUser: RequestHandler = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Make sure there credentials are given
  if (!email || !password) {
    res.status(400).json({ message: "Missing credentials" });
  }

  // check that user exist
  const userExist = await checkUserExist({ email: email });

  // Authentication forbidden if email doesn't exit
  if (!userExist) {
    res.status(401).json({ message: "Invalid email or password" });
  }

  const user: User[] = await getSingleUser({ email: email });

  const comparePassword = await bcrypt.compare(password, user[0].password);

  // Generate token
  if (comparePassword) {
    const token: string = generateToken(res, user[0].id);
    // Remove password from user object
    const userWithoutPassword = (({
      password,
      deleted_at,
      created_at,
      ...rest
    }) => rest)(user[0]);
    const data = { ...userWithoutPassword, api_token: token };

    res.status(200).json(convertKeysToCamelCase(data));
  } else {
    res.status(401).json({ message: "Invalid email or password" });
  }
});

// @desc        Register user
// route        POST api/v1/auth/register
// @access      Private
const registerUser: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const { email, password }: User = req.body;

    const loggedInUser = req.user;

    // Check that body is present
    if (!req.body) {
      res.status(400).json({ message: "No data provided!" });
    }

    const userExists = await checkUserExist({ email: email });

    // check that user doesn't exist in database
    if (userExists) {
      res.status(409).json({ message: "User already exists!" });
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

    const user = await createUser(data);

    // Remove password from user object
    const userWithoutPassword = (({ password, ...rest }) => rest)(user);
    delete userWithoutPassword.deleted_at;

    res.status(201).json(convertKeysToCamelCase(userWithoutPassword));
  }
);

// FORGOT PASSWORD
// @desc        Forgot password
// route        POST api/v1/auth/forgot-password
// @access      Private
const forgotPassword: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const { email }: { email: string } = req.body;

    // Check that body is provided
    if (!email) {
      res.status(400).json({ message: "No data provided!" });
    }

    const userExists = await checkUserExist({ email: email });

    // check that user doesn't exist in database
    if (!userExists) {
      res.status(404).json({ message: "User doesn't exists!" });
    }

    // Send reset password email
    const response = await sendResetPasswordEmail({
      to: `${email}`,
      from: "k.diala@kingstine.com",
      subject: "Reset Password",
    });

    if (response[0].statusCode !== 202) {
      res.status(500).json({ message: "Error sending email!" });
    }

    res.status(200).json({ message: "Check email to reset password!" });
  }
);

// RESET PASSWORD
// @desc        Reset user password
// route        POST api/v1/auth/reset-password
// @access      Private
const resetPassword: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const { new_password } = req.body;

    // Check that body is present
    if (!req.body) {
      res.status(400).json({ message: "No data provided!" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(new_password, 10);

    const data = {
      id: req.user?.id,
      password: hashedPassword,
    };

    const user = await updateUser(data);
    // Delete password from user object
    delete user.password;
    delete user.deleted_at;

    // Remove token from database
    await updateTokenRecord({ token: req.token, is_used: true });

    res.status(201).json(convertKeysToCamelCase(user));
  }
);

// @desc        Validate user token
// route        POST api/v1/auth/token/validate
// @access      public
const validateToken: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const token = req.body.token;

    // Check that body is present
    if (!token) {
      res.status(400).json({ message: "No token provided!" });
    }

    // Check if token exist in database
    const tokenRecord = await getTokenRecord(token);

    if (!tokenRecord) {
      res.status(401).json({ message: "Token is invalid!" });
    }

    const tokenAgeInMinutes: number =
      (Date.now() - Number(tokenRecord.created_at)) / (1000 * 60);

    if (tokenAgeInMinutes > 5 || tokenRecord.is_used) {
      res.status(401).json({ message: "Expired Token!" });
    }

    res.status(200).json({ message: "Token is valid!" });
  }
);

// @desc        Logout user/destroy token
// route        POST api/v1/auth/logout
// @access      private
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
