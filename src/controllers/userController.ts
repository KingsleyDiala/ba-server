import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllUsers,
  getUser as getSingleUser,
  updateUser as patchUser,
  deleteUsers,
  createUser,
  checkUserExist,
} from "../helper/db/auth/users.js";
import { Request } from "express";

// Types
import { User } from "@prisma/client";

interface CustomRequest extends Request {
  user?: User;
}

// Create new user
// route        POST api/user
// @access      Private
const createUserRecord: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const { id, ...rest } = req.body;

    const recordExist = await checkUserExist({ email: rest.email });

    if (recordExist) {
      res.status(400);
      throw new Error("Record already exists!");
    }

    const data = { ...rest };

    const record = await createUser(data);

    const responseData = (({ password, ...rest }) => rest)(record);

    res.status(201).json(responseData);
  }
);

// @desc        Get users
// route        POST api/users
// @access      Private
const getUsers: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllUsers();
  res.status(200).json(record);
});

// @desc        Get user
// route        POST api/users/profile
// @access      Private
const getUser: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const { id }: { id?: string } = req.query;

    // Make sure id is provided
    if (!id) {
      res.status(400);
      throw new Error("No record specified.");
    }

    const recordExist = await checkUserExist({ id });

    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot update record with id ${id}.`);
    }

    const record = await getSingleUser({ id: id });
    const response = (({ password, ...rest }) => rest)(record[0]);

    res.status(200).json(response);
  }
);

// @desc        UPDATE user profile
// route        PUT api/users/profile
// @access      private
const updateUser: RequestHandler = asyncHandler(
  async (req: CustomRequest, res) => {
    const { id, password, ...rest } = req.body;

    // Make sure id is provided
    if (!id) {
      res.status(400);
      throw new Error("No record specified.");
    }

    const recordExist = await checkUserExist({ id: id });

    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot update record with id ${id}.`);
    }

    const updated_by = req.user.id;
    const updated_at = new Date().toISOString();

    const data = { ...rest, updated_by, updated_at, id };

    const updatedRecord = await patchUser(data);

    const responseData = (({ password, ...rest }) => rest)(updatedRecord);

    res.status(200).json(responseData);
  }
);

// @desc        Delete user
// route        DELETE api/users/profile
// @access      Public
const deleteUser: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray: string[] = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (
    !idsArray ||
    !Array.isArray(idsArray) ||
    idsArray.length === 0 ||
    !req.body.ids
  ) {
    res.status(400);
    throw new Error("Invalid or missing IDs.");
  }

  for (const id of idsArray) {
    const recordExist = await checkUserExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }

  const action = await deleteUsers(idsArray);

  res.status(200).json(action);
});

export { updateUser, deleteUser, getUser, getUsers, createUserRecord };
