# Users Routes

This file contains the implementation of the users routes for the application.

## Table of Contents

- [Register Ticket](#getUser)
- [Update Ticket](#forgot-password)
- [Delete Ticket](#reset-password)
- [Get all Tickets](#register)
- [Get a Ticket](#register)

---

## Register Ticket

**Endpoint:** `POST api/v1/tickets/register`

**Access:** Private

This endpoint is used to register a new ticket. It expects a ticket object in the request body. If the ticket is successfully registered, it returns the ticket data.

**Request Body:**

- `ticket`: The ticket object to be registered.

---

## Update Ticket

**Endpoint:** `PATCH api/v1/tickets/update`

**Access:** Private

This endpoint is used to update a ticket's information. It expects a ticket object in the request body. If the ticket is successfully updated, it returns the updated ticket data.

**Request Body:**

- `ticket`: The ticket object to be updated.

---

## Delete Ticket

**Endpoint:** `DELETE api/v1/tickets/delete`

**Access:** Private

This endpoint is used to delete a ticket. It expects a ticket ID in the request body. If the ticket is successfully deleted, it returns a success message.

**Request Body:**

- `id`: The ID of the ticket to be deleted.

---

## Get Tickets

**Endpoint:** `GET api/v1/tickets`

**Access:** Private

This endpoint is used to get all tickets. It returns a list of all tickets in the database.

**Request Body:** None

---

## Get Ticket

**Endpoint:** `GET api/v1/tickets/:id`

**Access:** Private

This endpoint is used to get a single ticket. It expects a ticket ID in the request parameters. If the ID matches a ticket in the database, it returns the ticket data.

**Request Parameters:**

- `id`: The ID of the ticket.