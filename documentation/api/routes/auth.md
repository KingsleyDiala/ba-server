# Authentication Routes

This file contains the implementation of the authentication routes for the application.

## Table of Contents

- [Login](#login)
- [Register](#register)
- [Forgot Password](#forgot-password)
- [Reset Password](#reset-password)

---

## Login User

**Endpoint:** `POST api/v1/auth/login`

**Access:** Public

This endpoint is used to authenticate a user. It expects an email and password in the request body. If the email and password match a user in the database, it generates a token and returns the user data (without the password) and the token. If the email and password do not match, it returns a 401 status and an error message.

**Request Body:**

- `email`: The email of the user.
- `password`: The password of the user.

---

## Register User

**Endpoint:** `POST api/v1/auth/register`

**Access:** Private

This endpoint is used to register a new user. It expects an email and password in the request body. If the email already exists in the database, it returns a 400 status and an error message. If the email does not exist, it creates a new user in the database and returns the user data (without the password).

**Request Body:**

- `email`: The email of the user.
- `password`: The password of the user.

---

## Logout User

**Endpoint:** `POST api/v1/auth/logout`

**Access:** Private

This endpoint is used to log out a user. It destroys the token by setting it to an empty string and setting its expiration date to the past. It then returns a 200 status and a message indicating that the user has been logged out.

**Request Body:** None
