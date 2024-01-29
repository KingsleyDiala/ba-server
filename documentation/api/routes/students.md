# Student Routes

This file contains the implementation of the student routes for the application.

## Table of Contents

- [Get a Student](#getUser)
- [Get all Students](#register)
- [Update Student](#forgot-password)
- [Delete Student](#reset-password)

---

## Get Student

**Endpoint:** `GET api/v1/fahrschule/students/:id`

**Access:** Private

This endpoint is used to get a single student. It expects a student ID in the request parameters. If the ID matches a student in the database, it returns the student data.

**Request Parameters:**

- `id`: The ID of the student.

---

## Get Students

**Endpoint:** `GET api/v1/fahrschule/students`

**Access:** Private

This endpoint is used to get all students. It returns a list of all students in the database.

**Request Body:** None

---

## Register Student

**Endpoint:** `POST api/v1/fahrschule/students/register`

**Access:** Private

This endpoint is used to register a new student. It expects a student object in the request body. If the student is successfully registered, it returns the student data.

**Request Body:**

- `student`: The student object to be registered.

---

## Update Student

**Endpoint:** `PATCH api/v1/fahrschule/students/update`

**Access:** Private

This endpoint is used to update a student's information. It expects a student object in the request body. If the student is successfully updated, it returns the updated student data.

**Request Body:**

- `student`: The student object to be updated.

---

## Delete Student

**Endpoint:** `DELETE api/v1/fahrschule/students/delete`

**Access:** Private

This endpoint is used to delete a student. It expects a student ID in the request body. If the student is successfully deleted, it returns a success message.

**Request Body:**

- `id`: The ID of the student to be deleted.
