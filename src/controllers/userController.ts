import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllUsersService,
  getUserService,
  updateUserService,
  deleteUsersService,
  checkUserExist,
} from "../services/db/auth/userService.js";
import { Request } from "express";

// Types
import { User } from "@prisma/client";
import {
  BadRequestError,
  NotFoundError,
} from "../../src/middleware/appError.js";

interface CustomRequest extends Request {
  user?: User;
}

// @desc        Get users
// route        POST api/v1/users/
// @access      Private
const getUsersController: RequestHandler = asyncHandler(
  async (_, res, next) => {
    try {
      const record = await getAllUsersService();
      res.status(200).json(record);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Get user
// route        POST api/v1/users/profile
// @access      Private
const getUserController: RequestHandler = asyncHandler(
  async (req: CustomRequest, res, next) => {
    try {
      const { id }: { id?: string } = req.params;

      // Make sure id is provided
      if (!id) {
        throw new BadRequestError("No record specified.");
      }

      const recordExist = await checkUserExist({ id });

      if (!recordExist) {
        throw new NotFoundError(
          `Record not found! Cannot update record with id ${id}.`
        );
      }

      const record = await getUserService({ id: id });
      const response = (({ password, ...rest }) => rest)(record);
      delete response.deleted_at;

      res.status(200).json(response);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE user profile
// route        PUT api/v1/users/profile
// @access      private
const updateUserController: RequestHandler = asyncHandler(
  async (req: CustomRequest, res, next) => {
    try {
      const { password, ...rest } = req.body;
      const { id } = req.params;

      // Make sure id is provided
      if (!id) {
        throw new BadRequestError("No record specified.");
      }

      const recordExist = await checkUserExist({ id: id });

      if (!recordExist) {
        throw new NotFoundError(
          `Record not found! Cannot update record with id ${id}.`
        );
      }

      const data = { ...rest };

      const updatedRecord = await updateUserService(id, data);

      const responseData = (({ password, ...rest }) => rest)(updatedRecord);
      delete responseData.deleted_at;

      res.status(200).json(responseData);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Delete user
// route        DELETE api/v1/users/profile
// @access      Private
const deleteUserController: RequestHandler = asyncHandler(
  async (req, res, next) => {
    try {
      const idsArray: string[] = JSON.parse(req.body.ids);

      // Check if 'ids' is provided and is an array
      if (
        !idsArray ||
        !Array.isArray(idsArray) ||
        idsArray.length === 0 ||
        !req.body.ids
      ) {
        throw new BadRequestError("Invalid or missing IDs.");
      }

      for (const id of idsArray) {
        const recordExist = await checkUserExist({ id: id });

        // Return error if id doesn't exist
        if (!recordExist) {
          throw new NotFoundError(
            `Record not found! Cannot delete record with ID ${id}.`
          );
        }
      }

      const action = await deleteUsersService(idsArray);

      res.status(200).json(action);
    } catch (error) {
      next(error);
    }
  }
);

export {
  updateUserController,
  deleteUserController,
  getUserController,
  getUsersController,
};
