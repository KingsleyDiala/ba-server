import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import pool from "../config/db.js";
import bcrypt from 'bcrypt';
import { checkRecordExists, generateUniqueID, getRecord, deleteRecord } from "../helper/api/db.js";
import generateToken from "../utils/generateToken.js";

// @desc        Auth user/set token
// route        POST api/users/auth
// @access      Public
const authUser: RequestHandler = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await pool.query(`SELECT * FROM users WHERE email = $1`, [email])
  
    function userFound() {
      if (user.rowCount > 0) {
        return user.rows[0].password;
      } else {
        throw new Error("Invalid email or password");
      }
    }
  const comparePassword = await bcrypt.compare(password, userFound());
  
  if (user.rowCount > 0 && comparePassword) {
    const token = generateToken(res, user.rows[0].id);
    res.status(201).json({
      id: user.rows[0].id,
      first_name: user.rows[0].first_name,
      last_name: user.rows[0].last_name,
      email: user.rows[0].email,
      role: user.rows[0].role,
      token,
    })
    
  } else {
    res.status(401);
    throw new Error('Invalid email or password.');
  }

});

// @desc        Get user
// route        POST api/users/profile
// @access      Private
const getUser: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;
  const record = await getRecord({argument: id, table_name: 'users', column_name: 'id'})
  res.status(200).json(record);
});

// @desc        Register user/set token
// route        POST api/users
// @access      Public
const registerUser: RequestHandler = asyncHandler(async (req, res) => {
  interface bodyProps {
    email: string;
    password: string;
    first_name: string;
    last_name: string;
    admin: boolean;
  }
  const { email, password, first_name, last_name, admin }: bodyProps = req.body;

  const hashedPassword = await bcrypt.hash(password, 10);

  // check that user doesn't exist in database
  if (await checkRecordExists({
      argument: `${email}`,
      tableName: "users",
      columnName: "email",
    })) {
    res.status(400);
    throw new Error("User already exists");
  };

  // generate new id
  const userID = await generateUniqueID({ digits: 10, column_name: 'id', table_name: 'users' });


  const user = await pool.query(
    `INSERT INTO users 
    (id, first_name, last_name, admin, email, password)
    VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [userID, first_name, last_name, admin, email, hashedPassword]
  );

  // Insert token before response
  generateToken(res, user.rows[0].id);
  
  res.status(201).json(user.rows);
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
const updateUser: RequestHandler = asyncHandler(async (req, res) => {
  const { first_name, last_name, admin, email, id } = req.body;

  const recordExist = await checkRecordExists({argument: id, tableName: 'users', columnName: 'id'})

  if (!recordExist) {
    res.status(400);
    throw new Error(`Record not found! Cannot update record with id ${id}.`)
  } else {
    const updateRecord = await pool.query(
      `UPDATE users SET first_name = $1, last_name = $2, admin = $3, email=$4 WHERE id = $5 RETURNING *`, [first_name, last_name, admin, email, id]
    );
    updateRecord
      ? res.status(200).json(updateRecord.rows)
      : res
          .status(404)
          .json({ message: "Something went wrong while updating record." });
  }

});

// @desc        Delete user/destroy token
// route        DELETE api/users/profile
// @access      Public
const deleteUser: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const action = await deleteRecord({
    argument: id,
    table_name: "users",
    column_name: "id",
  });

  res.status(200).json(action);
});



export { authUser, registerUser, logoutUser, updateUser, deleteUser, getUser };

