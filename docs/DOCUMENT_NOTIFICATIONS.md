# Document Notifications for User Accounts

## Overview

This document describes all document-related notifications that are sent to User accounts (admins/staff) who create, generate, or manage student documents.

## Notification Scenarios

### 1. Automatic Document Generation (During Student Creation)

**Trigger:** When a new student is created and auto-generate templates exist

**Location:** `src/services/db/fahrschule/students.ts` (lines 207-268)

**Recipient:** The `created_by` account (user who created the student)

**Notifications Sent:**

- ✅ **Success Notification** - Sent once if any documents were generated
  - Message: "Successfully generated X document(s) for [Student Name]"
  - Priority: LOW
  - Includes: Document count, student name, action URL
  - Action URL: `/students/{studentId}/documents`

- ⚠️ **Failure Notifications** - Sent once per failed template
  - Message: "Failed to generate [Template Name] for [Student Name]"
  - Priority: MEDIUM
  - Includes: Template name, error message, student name, action URL
  - Action URL: `/students/{studentId}/documents`

**Behavior:**

- Runs asynchronously (non-blocking)
- Uses dynamic imports to avoid circular dependencies
- Errors in notification sending are logged but don't affect student creation

---

### 2. Manual Document Generation (Bulk or Specific)

**Trigger:** When a user manually generates documents via API

**Endpoints:**

- `POST /api/v1/students/:studentId/documents/generate` (bulk or specific)
- `POST /api/v1/students/:studentId/documents/generate/:templateId` (single template)

**Location:** `src/services/document-service.ts` (function `generateSpecificDocumentsForStudent`)

**Recipient:** The `created_by` account (user who triggered the generation)

**Notifications Sent:**

- ✅ **Success Notification** - Sent once if any documents were generated
  - Message: "Successfully generated X document(s) for [Student Name]"
  - Priority: LOW
  - Includes: Document count, student name, action URL
  - Action URL: `/students/{studentId}/documents`

- ⚠️ **Failure Notifications** - Sent once per error
  - Message: "Failed to generate [Template Name] for [Student Name]"
  - Priority: MEDIUM
  - Includes: Template name, error message, student name, action URL
  - Action URL: `/students/{studentId}/documents`

**Behavior:**

- Runs asynchronously (non-blocking)
- Uses dynamic imports to avoid circular dependencies
- Errors in notification sending are logged but don't affect document generation
- Works for both bulk generation (all missing documents) and specific template generation
- Works for regeneration scenarios (forceRegenerate flag)

---

## Implementation Details

### Non-Blocking Architecture

All document generation notifications use a **non-blocking async pattern**:

```typescript
Promise.resolve()
  .then(async () => {
    // Import notification functions dynamically
    const { createNotification } = await import("./notification-service.js");

    // Send notifications
    await createNotification(notificationData);
  })
  .catch(err => {
    console.error("Error in notification processing:", err);
  });
```

This ensures that:

- Student creation never fails due to notification errors
- Document generation never fails due to notification errors
- Notifications are "fire and forget"

### Dynamic Imports

All notification-related imports are dynamic to avoid circular dependencies:

```typescript
const { createNotification } = await import("./notification-service.js");
const { createDocumentGenerationSuccessNotification, createDocumentGenerationFailureNotification } =
  await import("../utils/notification-templates.js");
```

### Error Handling

All notification operations have try-catch blocks that:

- Log errors to console for debugging
- Don't throw errors (preventing disruption of main flow)
- Provide specific error context (which notification failed)

---

## Notification Templates

### Success Template

**Function:** `createDocumentGenerationSuccessNotification()`

**Parameters:**

- `account_id`: UUID of the user who generated documents
- `studentName`: Full name of the student (First + Last)
- `documentCount`: Number of documents successfully generated
- `entity_id`: Student UUID (for tracking)
- `action_url`: Deep link to student documents page

**Localized Messages:**

- EN: "Successfully generated X document(s) for [Student Name]"
- DE: "Erfolgreich X Dokument(e) für [Student Name] erstellt"

---

### Failure Template

**Function:** `createDocumentGenerationFailureNotification()`

**Parameters:**

- `account_id`: UUID of the user who triggered generation
- `studentName`: Full name of the student (First + Last)
- `templateName`: Name of the template that failed
- `errorMessage`: Technical error message
- `entity_id`: Student UUID (for tracking)
- `action_url`: Deep link to student documents page

**Localized Messages:**

- EN: "Failed to generate [Template Name] for [Student Name]: [Error Message]"
- DE: "Fehler beim Generieren von [Template Name] für [Student Name]: [Fehlermeldung]"

---

## Missing Notification Scenarios

The following document-related events currently do **NOT** send notifications (potential future enhancements):

### Student-Side Events (For Future Implementation)

These would be sent to Student/Instructor accounts (not User accounts):

- 📄 Document signature required
- ✍️ Document signed by student
- ⏰ Document expiration warning (30 days before expiry)
- 📋 All documents completed (ready for practical exam)

### Admin-Side Events (Potential Additions)

These would be sent to User accounts:

- 🗂️ Bulk document generation for multiple students completed
- 📊 Document generation statistics/summary (weekly digest)
- ⚠️ Document template validation failures
- 🔄 Document regeneration by another admin
- 🗑️ Document deletion/archival

---

## Frontend Integration

### Fetching Notifications

```typescript
// Get all notifications for the logged-in user
GET /api/v1/notifications
Query Params:
  - is_read: false (optional - only unread)
  - type: DOCUMENT_GENERATION_SUCCESS,DOCUMENT_GENERATION_FAILURE
  - priority: LOW,MEDIUM (optional)
  - limit: 20 (pagination)
  - offset: 0 (pagination)
```

### Marking as Read

```typescript
// Mark specific notification as read
PATCH /api/v1/notifications/:id
Body: { is_read: true }

// Mark multiple notifications as read
PATCH /api/v1/notifications/mark-read
Body: { notification_ids: ["uuid1", "uuid2"] }
```

### Notification UI Recommendations

1. **Success Notifications** (LOW priority):
   - Show as green toast/banner
   - Auto-dismiss after 5 seconds
   - Include document count and student name
   - "View Documents" action button

2. **Failure Notifications** (MEDIUM priority):
   - Show as orange/yellow warning banner
   - Persist until user dismisses
   - Include template name and truncated error
   - "View Details" action button to see full error
   - "Retry" action button to re-generate

3. **Action URLs**:
   - All notifications include `action_url`
   - Frontend should navigate to this URL when user clicks notification
   - Format: `/students/{studentId}/documents`

---

## Testing Notifications

### Manual Testing Scenarios

#### Test 1: Auto-Generation During Student Creation

1. Create a new student via API: `POST /api/v1/students`
2. Ensure student's branch has auto-generate document templates
3. Check notifications for the creating user: `GET /api/v1/notifications`
4. Verify success notification appears with correct document count
5. If any templates failed, verify failure notifications appear

#### Test 2: Manual Bulk Generation

1. Create a student without auto-generated documents
2. Manually generate documents: `POST /api/v1/students/:studentId/documents/generate`
3. Check notifications for the requesting user
4. Verify success notification appears

#### Test 3: Manual Specific Generation

1. Generate specific template: `POST /api/v1/students/:studentId/documents/generate/:templateId`
2. Check notifications for the requesting user
3. Verify success notification appears with count = 1

#### Test 4: Regeneration

1. Generate a document for a student
2. Regenerate the same document with `forceRegenerate: true`
3. Verify success notification is sent again

#### Test 5: Generation Failure

1. Create an invalid document template (malformed content)
2. Try to generate it for a student
3. Verify failure notification appears with error details

### Automated Testing

See existing test suites:

- Unit tests: `tests/unit/services/notification-service.test.ts`
- Integration tests: `tests/integration/notifications/*.test.ts`

---

## Database Queries

### Find All Document Notifications for a User

```sql
SELECT * FROM "Notification"
WHERE account_id = 'user-uuid'
  AND type IN ('DOCUMENT_GENERATION_SUCCESS', 'DOCUMENT_GENERATION_FAILURE')
ORDER BY created_at DESC
LIMIT 20;
```

### Find Unread Document Failure Notifications

```sql
SELECT * FROM "Notification"
WHERE account_id = 'user-uuid'
  AND type = 'DOCUMENT_GENERATION_FAILURE'
  AND is_read = false
  AND expires_at > NOW()
ORDER BY created_at DESC;
```

### Count Document Notifications by Student

```sql
SELECT
  entity_id AS student_id,
  COUNT(*) AS notification_count
FROM "Notification"
WHERE account_id = 'user-uuid'
  AND entity_type = 'STUDENT'
  AND type LIKE 'DOCUMENT_GENERATION_%'
GROUP BY entity_id
ORDER BY notification_count DESC;
```

---

## Performance Considerations

### Notification Volume Estimates

- **Average school**: 50-100 new students/month = 50-100 notifications/month
- **Large school**: 200-500 new students/month = 200-500 notifications/month
- **Bulk operations**: Up to 1000 notifications/day during peak enrollment

### Indexing

The following indexes optimize document notification queries:

```prisma
@@index([account_id, type, created_at])
@@index([account_id, is_read, created_at])
@@index([entity_id, entity_type, created_at])
@@index([expires_at])
```

### Retention Policy

- Notifications expire after **90 days** (configurable)
- Daily cleanup job runs at 01:00 UTC
- Expired notifications are soft-deleted (retained for analytics)

---

## Troubleshooting

### Notifications Not Appearing

1. Check if notification was created:

   ```sql
   SELECT * FROM "Notification"
   WHERE account_id = 'user-uuid'
   ORDER BY created_at DESC LIMIT 10;
   ```

2. Check server logs for notification errors:

   ```bash
   grep "Failed to send document" logs/app.log
   ```

3. Verify user account exists and is active:
   ```sql
   SELECT * FROM "Account" WHERE id = 'user-uuid';
   ```

### Notifications Not Triggering

1. Verify `created_by` parameter is passed to document service
2. Check if dynamic imports are resolving correctly
3. Look for circular dependency warnings in logs

### Performance Issues

1. Check notification table size:

   ```sql
   SELECT COUNT(*) FROM "Notification";
   ```

2. Verify cleanup job is running:

   ```sql
   SELECT * FROM "Notification" WHERE expires_at < NOW() LIMIT 10;
   ```

3. Monitor notification creation time in logs

---

## Related Documentation

- **Notification API**: `docs/api/NOTIFICATION_API.md`
- **Notification System**: `docs/api/NOTIFICATION_API.md#system-architecture`
- **Document Management**: `docs/DOCUMENT_MANAGEMENT_SYSTEM.md`
- **Student Routes**: `docs/api/routes/students.md`

---

## Future Enhancements

### Short-Term (Next Sprint)

- [ ] Bulk operation notifications for multi-student document generation
- [ ] Document expiration warnings (30/7/1 day before)
- [ ] Weekly digest email for unread document notifications

### Medium-Term (Next Quarter)

- [ ] Real-time notifications via WebSocket
- [ ] Push notifications for mobile apps
- [ ] Notification preferences (email, SMS, in-app)

### Long-Term (Next Year)

- [ ] AI-powered notification prioritization
- [ ] Notification analytics dashboard
- [ ] Smart notification batching (reduce noise)
- [ ] Role-based notification routing with channel subscriptions
