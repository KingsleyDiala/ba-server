# Users Routes

This file contains the implementation of the users routes for the application.

## Table of Contents

- [Get a User](#getUser)
- [Get all Users](#register)
- [Update User](#forgot-password)
- [Delete User](#reset-password)

---

## Get User

**Endpoint:** `POST api/v1/users/profile`

**Access:** Private

This endpoint is used to get a single user. It expects an `id` in the request query. If the `id` matches a user in the database, it returns the user data. If the `id` does not match any user, it returns a 400 status.

**Request Query:**

- `id`: The ID of the user.

---

## Get Users

**Endpoint:** `POST api/v1/users/`

**Access:** Private

This endpoint is used to get all users. It returns a list of all users in the database.

**Request Body:** None

---

## Update User

**Endpoint:** `PATCH api/v1/users/profile`

**Access:** Private

This endpoint is used to update a user's information. It expects an `id` in the request body, along with the fields to be updated. If the `id` matches a user in the database, it updates the user's information and returns the updated user data. If the `id` does not match any user, it returns a 400 status.

**Request Body:**

- `id`: The ID of the user.
- Other fields to be updated (e.g., `email`, `password`).

---

## Delete User

**Endpoint:** `DELETE api/v1/users/profile`

**Access:** Private

This endpoint is used to delete one or more users. It expects an array of `ids` in the request body. If the `ids` match users in the database, it deletes the users and returns a 200 status. If any `id` does not match a user, it returns a 404 status.

**Request Body:**

- `ids`: An array of user IDs to be deleted.
