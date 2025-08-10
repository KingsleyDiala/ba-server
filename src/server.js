"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// import module
var express_1 = require("express");
var dotenv = require("dotenv");
// Initialize module
dotenv.config();
var app = (0, express_1.default)();
var port = process.env.PORT || 8000;
app.get("/", function (req, res) {
  return res.send("Hello World!");
});
app.listen(port, function () {
  return console.log("Server running and listening on port ".concat(port, "!"));
});
// Routes ** USERS **
// ** GET /api/users/profile ** - Get user profile
// ** POST /api/users ** - Register a user
// ** POST /api/users/auth ** - Authenticate a user and get token
// ** POST /api/users/logout ** - Log user out and clear cookie
// ** PUT /api/users/profile ** - Update user profile
// ** DELETE /api/users/profile ** - Delete User
// ROUTES ** TICKETS **
// ** GET /api/tickets ** - Get tickets
// ** GET /api/tickets/ticket ** - Get ticket details
// ** POST /api/tickets ** - Create new ticket
// ** PUT /api/tickets/ticket ** - Update ticket
// ** DELETE /api/tickets/ticket ** - Delete ticket
// ROUTES ** STUDENT **
// ** GET /api/students ** - Get students
// ** GET /api/students/student ** - Get student details
// ** POST /api/students ** - Create new student
// ** PUT /api/students/student ** - Update student
// ** DELETE /api/tickets/ticket ** - Delete student
