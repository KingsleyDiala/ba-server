# Lesson Templates Feature Documentation

## Overview

The Lesson Templates feature allows users to save commonly used lesson configurations (e.g., "Theory Lesson - 90 mins", "Practical Driving - 2 hours") to reduce repetitive tasks when creating new lessons. Templates can include default duration, chapters, and instructors.

## Database Schema

### LessonTemplate Model

```prisma
model LessonTemplate {
  id               String             @id @default(uuid())
  name             String             @db.VarChar(200)
  description      String?            @db.VarChar(1000)
  duration_minutes Int
  chapter_ids      String[]           @default([])
  instructor_id    String?
  user_id          String
  branch_id        String?
  created_at       DateTime           @default(now())
  updated_at       DateTime           @updatedAt
  deleted_at       DateTime?

  instructor DrivingInstructor? @relation(fields: [instructor_id], references: [id], onDelete: SetNull)
  user       User                @relation(fields: [user_id], references: [id], onDelete: Cascade)
  branch     Branch?             @relation(fields: [branch_id], references: [id], onDelete: SetNull)

  @@index([user_id])
  @@index([branch_id])
  @@index([deleted_at])
  @@map("lesson_templates")
}
```

**Migration Applied**: `20251204194016_add_lesson_template`

## API Endpoints

All endpoints require authentication via `authenticateAccount` middleware.

### 1. Create Lesson Template

**POST** `/api/v1/fahrschule/lesson-templates`

**Request Body**:

```json
{
  "name": "Theory Lesson - 90 mins",
  "description": "Standard theory lesson covering traffic rules",
  "duration_minutes": 90,
  "chapter_ids": ["chapter-uuid-1", "chapter-uuid-2"],
  "instructor_id": "instructor-uuid",
  "branch_id": "branch-uuid"
}
```

**Validation Rules**:

- `name`: Required, 1-200 characters
- `description`: Optional, max 1000 characters
- `duration_minutes`: Required, positive integer, max 600
- `chapter_ids`: Optional array of chapter UUIDs
- `instructor_id`: Optional, validated against existing instructors
- `branch_id`: Optional, validated against existing branches

**Response** (201):

```json
{
  "success": true,
  "message": "Lesson template created successfully",
  "data": {
    "id": "template-uuid",
    "name": "Theory Lesson - 90 mins",
    "description": "Standard theory lesson covering traffic rules",
    "duration_minutes": 90,
    "chapter_ids": ["chapter-uuid-1", "chapter-uuid-2"],
    "instructor_id": "instructor-uuid",
    "user_id": "user-uuid",
    "branch_id": "branch-uuid",
    "created_at": "2025-01-01T10:00:00Z",
    "updated_at": "2025-01-01T10:00:00Z",
    "deleted_at": null,
    "instructor": {
      /* instructor details */
    },
    "user": {
      /* user details */
    },
    "branch": {
      /* branch details */
    }
  }
}
```

### 2. List Lesson Templates

**GET** `/api/v1/fahrschule/lesson-templates`

**Query Parameters**:

- `branch_id` (optional): Filter by branch
- `user_id` (optional): Filter by user
- `search` (optional): Search by name (case-insensitive)
- `limit` (optional): Number of results per page (default: 10)
- `offset` (optional): Pagination offset (default: 0)

**Example**: `/api/v1/fahrschule/lesson-templates?branch_id=branch-uuid&search=theory&limit=20&offset=0`

**Response** (200):

```json
{
  "success": true,
  "message": "Lesson templates retrieved successfully",
  "data": [
    {
      "id": "template-uuid-1",
      "name": "Theory Lesson - 90 mins"
      /* ... other fields ... */
    },
    {
      "id": "template-uuid-2",
      "name": "Practical Driving - 2 hours"
      /* ... other fields ... */
    }
  ],
  "pagination": {
    "total": 15,
    "limit": 20,
    "offset": 0
  }
}
```

### 3. Get Single Lesson Template

**GET** `/api/v1/fahrschule/lesson-templates/:id`

**Response** (200):

```json
{
  "success": true,
  "message": "Lesson template retrieved successfully",
  "data": {
    "id": "template-uuid",
    "name": "Theory Lesson - 90 mins"
    /* ... full template details with relations ... */
  }
}
```

### 4. Update Lesson Template

**PATCH** `/api/v1/fahrschule/lesson-templates/:id`

**Request Body** (all fields optional):

```json
{
  "name": "Updated Theory Lesson - 120 mins",
  "duration_minutes": 120,
  "chapter_ids": ["chapter-uuid-3"]
}
```

**Response** (200):

```json
{
  "success": true,
  "message": "Lesson template updated successfully",
  "data": {
    /* updated template */
  }
}
```

### 5. Delete Lesson Template

**DELETE** `/api/v1/fahrschule/lesson-templates/:id`

Performs soft delete by setting `deleted_at` timestamp.

**Response** (200):

```json
{
  "success": true,
  "message": "Lesson template deleted successfully",
  "data": {
    /* deleted template */
  }
}
```

## Service Layer

**File**: `src/services/db/fahrschule/lessonTemplateService.ts`

### Key Functions

1. **getAllLessonTemplates(query)**
   - Supports filtering, search, pagination
   - Excludes soft-deleted records
   - Returns templates with instructor, user, branch relations

2. **getLessonTemplate(id)**
   - Fetches single template with full relations
   - Returns NotFoundError if not found

3. **createLessonTemplate(data)**
   - Validates instructor, branch, chapters before creation
   - Automatically sets user_id from authenticated context
   - Returns created template with relations

4. **updateLessonTemplate(id, data)**
   - Partial updates supported
   - Validates instructor, branch, chapters if provided
   - Returns updated template with relations

5. **deleteLessonTemplate(id)**
   - Soft delete using deleted_at timestamp
   - Returns deleted template

## Validation Middleware

**File**: `src/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.ts`

### Schemas

1. **createLessonTemplateValidatorMiddleware**
   - Validates all required fields for creation
   - Uses Zod for schema validation

2. **updateLessonTemplateValidatorMiddleware**
   - All fields optional (partial validation)
   - Validates provided fields according to same rules

## Localization

### English (EN)

- `templateCreated`: "Lesson template created successfully"
- `templateUpdated`: "Lesson template updated successfully"
- `templateRetrieved`: "Lesson template retrieved successfully"
- `templatesRetrieved`: "Lesson templates retrieved successfully"
- `templateDeleted`: "Lesson template deleted successfully"

### German (DE)

- `templateCreated`: "Unterrichtsvorlage erfolgreich erstellt"
- `templateUpdated`: "Unterrichtsvorlage erfolgreich aktualisiert"
- `templateRetrieved`: "Unterrichtsvorlage erfolgreich abgerufen"
- `templatesRetrieved`: "Unterrichtsvorlagen erfolgreich abgerufen"
- `templateDeleted`: "Unterrichtsvorlage erfolgreich gelöscht"

## Usage Example

### Creating a Template for Quick Lesson Creation

1. **Create Template**:

```bash
POST /api/v1/fahrschule/lesson-templates
{
  "name": "Night Driving - 2 hours",
  "description": "Night driving practice session",
  "duration_minutes": 120,
  "instructor_id": "default-instructor-uuid",
  "branch_id": "main-branch-uuid"
}
```

2. **List Templates**:

```bash
GET /api/v1/fahrschule/lesson-templates?branch_id=main-branch-uuid
```

3. **Use Template When Creating Lesson**:
   - Frontend fetches template
   - Pre-fills lesson creation form with template values
   - User can modify if needed before creating actual lesson

## Error Handling

### Common Errors

1. **404 Not Found**: Template does not exist
2. **400 Bad Request**:
   - Invalid instructor_id (instructor not found)
   - Invalid branch_id (branch not found)
   - Invalid chapter_ids (chapters not found)
3. **401 Unauthorized**: Missing authentication
4. **422 Unprocessable Entity**: Validation errors

## Files Created/Modified

### New Files

1. `prisma/migrations/20251204194016_add_lesson_template/migration.sql`
2. `src/services/db/fahrschule/lessonTemplateService.ts`
3. `src/middleware/validators/fahrschule/lessonTemplateValidationMiddleware.ts`
4. `src/controllers/fahrschule/lessonTemplateController.ts`
5. `src/routes/fahrschule/lessonTemplateRoutes.ts`

### Modified Files

1. `prisma/schema.prisma` - Added LessonTemplate model
2. `src/utils/server.ts` - Registered lesson template routes
3. `src/locales/en/success.json` - Added EN messages
4. `src/locales/de/success.json` - Added DE messages
5. `src/utils/response-translation-helper.ts` - Added response helper methods

## Testing

### Manual Testing Checklist

- [ ] Create template with all fields
- [ ] Create template with only required fields
- [ ] List all templates
- [ ] Filter templates by branch_id
- [ ] Search templates by name
- [ ] Test pagination (limit/offset)
- [ ] Get single template by ID
- [ ] Update template (partial update)
- [ ] Delete template (soft delete)
- [ ] Verify authentication on all endpoints
- [ ] Verify validation errors for invalid data
- [ ] Test localized messages in EN and DE

## Future Enhancements

1. **Template Categories**: Add category field for better organization
2. **Template Sharing**: Allow templates to be shared between users/branches
3. **Usage Statistics**: Track how often each template is used
4. **Bulk Operations**: Create multiple lessons from templates at once
5. **Template Versioning**: Keep history of template changes

## Notes

- All templates are user-specific (tied to user_id)
- Soft delete pattern preserves data for audit purposes
- Instructor and branch are optional to allow flexible templates
- Chapter IDs stored as array for future multi-chapter support
- Duration limited to 600 minutes (10 hours) for safety
