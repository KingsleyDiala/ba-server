import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllUsersService,
  getUserService,
  updateUserService,
  deleteUsersService,
  createUserService,
} from "@/services/db/auth/userService.js";
import { Request } from "express";
import { BadRequestError } from "@/middleware/appError.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get users
// route        POST api/v1/users/
// @access      Private
const getUsersController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const record = await getAllUsersService();
    const userWithoutPassword = record.map(({ password, ...rest }) => rest);

    res.status(200).json({
      success: true,
      message: rm.user.usersRetrieved(),
      data: userWithoutPassword,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get user
// route        POST api/v1/users/:id
// @access      Private
const getUserController: RequestHandler = asyncHandler(async (req: Request, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id }: { id?: string } = req.params;

    const record = await getUserService({ id: id });
    const response = (({ password, ...rest }) => rest)(record);

    res.status(200).json({
      success: true,
      message: rm.user.userRetrieved(),
      data: response,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE user profile
// route        PATCH api/v1/users
// @access      private
const updateUserController: RequestHandler = asyncHandler(async (req: Request, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { password, ...data } = req.body;
    const { id } = req.params;

    // Make sure id is provided
    if (!id) {
      throw new BadRequestError(rm.error.user.noUserIdProvided());
    }

    const updatedRecord = await updateUserService(id, data);
    const responseData = (({ password, ...rest }) => rest)(updatedRecord);

    res.status(200).json({
      success: true,
      message: rm.user.userUpdated(),
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        CREATE user
// route        POST api/v1/users
// @access      private
const createUserController: RequestHandler = asyncHandler(async (req: Request, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { password, ...data } = req.body;

    const updatedRecord = await createUserService(data);
    const responseData = (({ password, ...rest }) => rest)(updatedRecord);

    res.status(201).json({
      success: true,
      message: rm.user.userCreated(),
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Delete user
// route        DELETE api/v1/users
// @access      Private
const deleteUserController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idsArray: string[] = req.body.ids;

    // Check if 'ids' is provided and is an array
    if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0) {
      throw new BadRequestError(rm.error.user.invalidUserIds());
    }

    const action = await deleteUsersService(idsArray);

    res.status(200).json({
      success: true,
      message: rm.user.usersDeleted(),
      data: action,
    });
  } catch (error) {
    next(error);
  }
});

export {
  updateUserController,
  deleteUserController,
  getUserController,
  getUsersController,
  createUserController,
};
