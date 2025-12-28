# Availability Override Routes

This file contains the implementation of the availability override routes for instructor daily availability exceptions.

## Table of Contents

- [Overview](#overview)
- [Get Availability Overrides](#get-availability-overrides)
- [Get Single Override](#get-single-override)
- [Create Override](#create-override)
- [Create Bulk Overrides](#create-bulk-overrides)
- [Check Conflicts](#check-conflicts)
- [Update Override](#update-override)
- [Delete Override](#delete-override)

---

## Overview

Availability overrides allow instructors to manage daily exceptions to their regular availability schedule. There are two types:

- **BLOCK**: Block an entire day (vacation, sick leave, training, etc.)
- **ADDITION**: Add extra available time slots on a specific day

### Block Reasons

When creating a BLOCK override, you must specify a `block_reason`:

| Reason | Description (DE) |
|--------|-----------------|
| `VACATION` | Urlaub |
| `SICK_LEAVE` | Krankheit |
| `PERSONAL_DAY` | Persönlicher Tag |
| `TRAINING` | Fortbildung |
| `PUBLIC_HOLIDAY` | Feiertag |
| `OTHER` | Sonstiges (requires custom `reason` text) |

---

## Get Availability Overrides

**Endpoint:** `GET /api/v1/fahrschule/instructors/:instructorId/availability-overrides`

**Access:** Private (requires authentication)

Retrieves all availability overrides for an instructor within a date range.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID

**Query Parameters:**

- `start_date` (string, optional): Start date in YYYY-MM-DD format
- `end_date` (string, optional): End date in YYYY-MM-DD format

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "override-uuid",
      "instructor_id": "instructor-uuid",
      "date": "2025-01-15",
      "type": "BLOCK",
      "block_reason": "VACATION",
      "reason": null,
      "from_time": null,
      "till_time": null,
      "created_at": "2025-01-10T10:30:00Z",
      "updated_at": null
    },
    {
      "id": "override-uuid-2",
      "instructor_id": "instructor-uuid",
      "date": "2025-01-20",
      "type": "ADDITION",
      "block_reason": null,
      "reason": null,
      "from_time": "18:00",
      "till_time": "20:00",
      "created_at": "2025-01-10T11:00:00Z",
      "updated_at": null
    }
  ]
}
```

---

## Get Single Override

**Endpoint:** `GET /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId`

**Access:** Private (requires authentication)

Retrieves a single availability override by ID.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID
- `overrideId` (UUID): The override's ID

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "override-uuid",
    "instructor_id": "instructor-uuid",
    "date": "2025-01-15",
    "type": "BLOCK",
    "block_reason": "VACATION",
    "reason": null,
    "from_time": null,
    "till_time": null,
    "created_at": "2025-01-10T10:30:00Z",
    "updated_at": null
  }
}
```

**Error Responses:**

- `404 Not Found`: Override not found

---

## Create Override

**Endpoint:** `POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides`

**Access:** Private (requires authentication)

Creates a single availability override.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID

**Request Body (BLOCK type):**

```json
{
  "date": "2025-01-15",
  "type": "BLOCK",
  "block_reason": "VACATION"
}
```

**Request Body (BLOCK with OTHER reason):**

```json
{
  "date": "2025-01-15",
  "type": "BLOCK",
  "block_reason": "OTHER",
  "reason": "Doctor appointment"
}
```

**Request Body (ADDITION type):**

```json
{
  "date": "2025-01-15",
  "type": "ADDITION",
  "from_time": "18:00",
  "till_time": "20:00"
}
```

**Validation Rules:**

- `date`: Required, must be today or future date (past dates not allowed)
- `type`: Required, must be "BLOCK" or "ADDITION"
- `block_reason`: Required when type is "BLOCK"
- `reason`: Required when block_reason is "OTHER"
- `from_time`: Required when type is "ADDITION" (HH:mm format)
- `till_time`: Required when type is "ADDITION" (HH:mm format, must be after from_time)

**Response:**

```json
{
  "success": true,
  "message": "Availability override created successfully",
  "data": {
    "id": "new-override-uuid",
    "instructor_id": "instructor-uuid",
    "date": "2025-01-15",
    "type": "BLOCK",
    "block_reason": "VACATION",
    "created_at": "2025-01-10T10:30:00Z"
  }
}
```

**Error Responses:**

- `400 Bad Request`: Validation errors (past date, missing required fields)
- `409 Conflict`: Override already exists for this date

---

## Create Bulk Overrides

**Endpoint:** `POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides/bulk`

**Access:** Private (requires authentication)

Creates multiple availability overrides at once, with optional weekly recurrence.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID

**Request Body:**

```json
{
  "dates": ["2025-01-15", "2025-01-16", "2025-01-17"],
  "type": "BLOCK",
  "block_reason": "VACATION"
}
```

**Request Body (with weekly recurrence):**

```json
{
  "dates": ["2025-01-15"],
  "type": "BLOCK",
  "block_reason": "TRAINING",
  "recurrence": {
    "repeatWeekly": 4
  }
}
```

This will create blocks for 2025-01-15, 2025-01-22, 2025-01-29, and 2025-02-05.

**Validation Rules:**

- `dates`: Required array, 1-90 dates, no past dates
- `type`: Required, must be "BLOCK" or "ADDITION"
- `block_reason`: Required when type is "BLOCK"
- `reason`: Required when block_reason is "OTHER"
- `from_time` / `till_time`: Required when type is "ADDITION"
- `recurrence.repeatWeekly`: Optional, 1-12 weeks
- Date range cannot exceed 90 days

**Side Effects:**

When creating BLOCK overrides:
- Existing ADDITION overrides for the same dates are automatically deleted
- Pending booking requests for those dates are automatically rejected
- Affected students receive push notifications

**Response:**

```json
{
  "success": true,
  "message": "4 availability override(s) created successfully",
  "data": {
    "created": [
      {
        "id": "override-uuid-1",
        "date": "2025-01-15",
        "type": "BLOCK",
        "block_reason": "TRAINING"
      }
    ],
    "created_count": 4,
    "failed": [],
    "failed_count": 0,
    "rejected_requests_count": 2,
    "deleted_additions_count": 1
  }
}
```

**Partial Success Response:**

```json
{
  "success": true,
  "message": "3 blocks created, 1 failed",
  "data": {
    "created": [...],
    "created_count": 3,
    "failed": [
      {
        "date": "2025-01-15",
        "error": "Override already exists for this date"
      }
    ],
    "failed_count": 1,
    "rejected_requests_count": 0,
    "deleted_additions_count": 0
  }
}
```

---

## Check Conflicts

**Endpoint:** `POST /api/v1/fahrschule/instructors/:instructorId/availability-overrides/check-conflicts`

**Access:** Private (requires authentication)

Checks for existing appointments and pending booking requests on specific dates before blocking. This should be called before creating blocks to warn the user about potential conflicts.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID

**Request Body:**

```json
{
  "dates": ["2025-01-15", "2025-01-16", "2025-01-17"]
}
```

**Response (no conflicts):**

```json
{
  "success": true,
  "data": {
    "hasConflicts": false,
    "appointments": [],
    "pendingRequests": [],
    "totalAppointments": 0,
    "totalPendingRequests": 0
  }
}
```

**Response (with conflicts):**

```json
{
  "success": true,
  "data": {
    "hasConflicts": true,
    "appointments": [
      {
        "date": "2025-01-15",
        "count": 2,
        "details": [
          {
            "id": "appointment-uuid",
            "studentName": "Max Mustermann",
            "startTime": "10:00",
            "endTime": "11:30",
            "type": "FAHRSTUNDE"
          }
        ]
      }
    ],
    "pendingRequests": [
      {
        "date": "2025-01-16",
        "count": 1,
        "studentNames": ["Anna Schmidt"]
      }
    ],
    "totalAppointments": 2,
    "totalPendingRequests": 1
  }
}
```

**Usage in Mobile App:**

1. User selects dates to block
2. App calls `/check-conflicts` endpoint
3. If `hasConflicts` is true, show confirmation dialog:
   - "There are X appointments and Y pending requests on the selected dates. These will be cancelled/rejected. Continue?"
4. If user confirms, call `/bulk` endpoint to create blocks

---

## Update Override

**Endpoint:** `PATCH /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId`

**Access:** Private (requires authentication)

Updates an existing availability override.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID
- `overrideId` (UUID): The override's ID

**Request Body:**

```json
{
  "date": "2025-01-20",
  "block_reason": "SICK_LEAVE"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Availability override updated successfully",
  "data": {
    "id": "override-uuid",
    "instructor_id": "instructor-uuid",
    "date": "2025-01-20",
    "type": "BLOCK",
    "block_reason": "SICK_LEAVE",
    "updated_at": "2025-01-11T10:30:00Z"
  }
}
```

**Error Responses:**

- `400 Bad Request`: Validation errors
- `404 Not Found`: Override not found

---

## Delete Override

**Endpoint:** `DELETE /api/v1/fahrschule/instructors/:instructorId/availability-overrides/:overrideId`

**Access:** Private (requires authentication)

Soft-deletes an availability override.

**Path Parameters:**

- `instructorId` (UUID): The instructor's ID
- `overrideId` (UUID): The override's ID

**Response:**

```json
{
  "success": true,
  "message": "Availability override deleted successfully"
}
```

**Error Responses:**

- `404 Not Found`: Override not found

---

## Integration with Lesson Booking

When a student or admin tries to book a lesson on a blocked day, the system will reject the booking with an error:

```json
{
  "success": false,
  "message": "Max Mustermann has blocked this day.",
  "error": {
    "isBlocked": true,
    "title": "Day blocked"
  }
}
```

This validation occurs in the `validateInstructorAvailability` function and affects:
- Lesson creation
- Appointment booking
- Booking request approval

---

## Mobile API Client Example

```typescript
// Check for conflicts before blocking
const conflicts = await availabilityOverrideApi.checkConflicts(
  instructorId,
  ["2025-01-15", "2025-01-16"]
);

if (conflicts.data.hasConflicts) {
  // Show confirmation dialog to user
  const confirmed = await showConfirmDialog({
    title: "Existing appointments",
    message: `There are ${conflicts.data.totalAppointments} appointments
              and ${conflicts.data.totalPendingRequests} pending requests.
              These will be cancelled/rejected.`,
    confirmText: "Block anyway",
  });

  if (!confirmed) return;
}

// Create bulk blocks
const result = await availabilityOverrideApi.createBulkOverrides(instructorId, {
  dates: ["2025-01-15", "2025-01-16"],
  type: "BLOCK",
  block_reason: "VACATION",
  recurrence: { repeatWeekly: 2 },
});

console.log(`Created ${result.data.created_count} blocks`);
console.log(`Rejected ${result.data.rejected_requests_count} pending requests`);
```
