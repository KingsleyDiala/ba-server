import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import bcrypt from 'bcrypt';
import { getAllUsers, getUser as getSingleUser, updateUser as patchUser, deleteUsers, createUser, checkUserExist } from "../helper/db/fahrschule/users.js";
import generateToken from "../utils/generateToken.js";
import { Request } from "express";

// Types
import { User } from "@prisma/client";
import { generateUniqueNumericalID } from "../helper/db/general.js";

interface CustomRequest extends Request {
  user?: User;
}

// @desc        Auth user/set token
// route        POST api/users/auth
// @access      Public
const authUser: RequestHandler = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Make sure there credentials are given
  if (!email || !password) {
    res.status(400);
    throw new Error("Missing credentials")
  }

  // check that user exist
  const userExist = checkUserExist({ email: email });

  // Authentication forbidden if email doesn't exit
  if (!userExist) {
    res.status(401);
    throw new Error("Invalid email or password");
  }

  const user: User[] = await getSingleUser({email: email});
  
  const comparePassword = await bcrypt.compare(password, user[0].password);

  // Generate token
  
  if (comparePassword) {
    const token: string = generateToken(res, user[0].id);

    const userWithoutPassword = (({ password, ...rest }) => rest)(user[0]);
    const data = { ...userWithoutPassword, token }
    
    res.status(201).json(data);
    
  } else {
    res.status(401);
    throw new Error('Invalid email or password.');
  }

});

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
const getUser: RequestHandler = asyncHandler(async (req: CustomRequest, res) => {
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
});

// @desc        Register user
// route        POST api/users
// @access      Public
const registerUser: RequestHandler = asyncHandler(async (req: CustomRequest, res) => {
  const { email, password }: User = req.body;

  const loggedInUser = req.user;

  // Check that body is present
  if (!req.body) {
    throw new Error("No data provided!");
  }

  const userExists = await checkUserExist({ email: email });

  // check that user doesn't exist in database
  if (userExists) {
    res.status(409);
    throw new Error(`A user with ${email} already exists`);
  }

  // generate new id
  let userID: string;
  let userExist: boolean = true;

  // Generate new id if id already assigned to a user.
  while (userExist) {
    userID = generateUniqueNumericalID(10);
    userExist = await checkUserExist({ id: userID });
  }

  // Hash password
  const hashedPassword = await bcrypt.hash(password, 10);

  // Parsed Values
  const parsedRole: number = parseInt(req.body.role);

  const data: User = { ...req.body, id: userID, password: hashedPassword, created_by: loggedInUser.id, role: parsedRole };

  const user = await createUser(data);

  res.status(201).json(user);
});

// @desc        Logout user/destroy token
// route        POST api/users/Logout
// @access      private
const logoutUser: RequestHandler = asyncHandler(async (req, res) => {

  res.cookie('jwt', '', {
    expires: new Date(0),
    httpOnly: true,
  });

  res.status(200).json({message: 'User Logged out!'})
});

// @desc        UPDATE user profile
// route        PUT api/users/profile
// @access      private
const updateUser: RequestHandler = asyncHandler(async (req: CustomRequest, res) => {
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

  const responseData = (({password, ...rest}) => rest)(updatedRecord)

  res.status(200).json(responseData);
});

// @desc        Delete user
// route        DELETE api/users/profile
// @access      Public
const deleteUser: RequestHandler = asyncHandler(async (req, res) => {
  const idsArray: string[] = JSON.parse(req.body.ids);

  // Check if 'ids' is provided and is an array
  if (!idsArray || !Array.isArray(idsArray) || idsArray.length === 0 || !req.body.ids) {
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



export { authUser, registerUser, logoutUser, updateUser, deleteUser, getUser, getUsers };

