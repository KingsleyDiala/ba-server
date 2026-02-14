# Notification System API Documentation

## Overview

The notification system provides user notifications with 90-day auto-expiration, multilingual support (EN/DE), and comprehensive filtering capabilities. Notifications are automatically created for critical system events, administrative actions, and document management activities.

**Base URL**: `/api/v1/notifications`

**Authentication**: All endpoints require authentication via Bearer token or NextAuth session cookie.

**Rate Limiting**: Custom rate limiter applied (configured in backend).

---

## Critical Admin Notifications (Auto-Generated)

The following notifications are **automatically sent to admin accounts** for non-negotiable system events:

### 1. **System Error Notifications**

- **Trigger**: Any 5xx server error (500-599 status codes)
- **Type**: `ERROR`
- **Priority**: `URGENT`
- **Recipients**: All users with ADMIN, SUPER_ADMIN, or SYSTEM_ADMIN roles
- **Contains**: Error type, error message, stack trace, affected resource, request details (method, path, IP, user agent)
- **Action URL**: `/admin/system/logs`

### 2. **Scheduled Job Failure Notifications**

- **Trigger**: When any cron job fails (e.g., notification cleanup, session cleanup, course status updates)
- **Type**: `ERROR`
- **Priority**: `HIGH`
- **Recipients**: All admin accounts
- **Contains**: Job name, error message, next scheduled run time
- **Action URL**: `/admin/system/jobs`
- **Example Jobs**:
  - Notification Cleanup (daily at 1 AM UTC)
  - Session Cleanup
  - Course Status Updates
  - Login Log Cleanup

### 3. **Security Alert Notifications**

- **Trigger**: Suspicious activity or security events (to be integrated with audit system)
- **Type**: `WARNING`
- **Priority**: `URGENT`
- **Recipients**: All admin accounts
- **Contains**: Alert type, description, IP address, user agent, affected account ID
- **Action URL**: `/admin/audit-logs`
- **Future Use Cases**:
  - Multiple failed login attempts
  - Unauthorized access attempts
  - Privilege escalation attempts
  - Unusual activity patterns

### 4. **Bulk Operation Notifications**

- **Trigger**: Completion of bulk operations (success or partial failure)
- **Type**: `SUCCESS` or `WARNING` (if failures)
- **Priority**: `NORMAL` (success) or `HIGH` (partial failure)
- **Recipients**: User who initiated the operation
- **Contains**: Operation type, total records, success count, failure count, entity type
- **Example Operations**:
  - Bulk student updates
  - Bulk deletions
  - Bulk invoice generation
  - Batch data imports

### 5. **Payment Processing Failure Notifications**

- **Trigger**: When payment/invoice processing fails and requires admin intervention
- **Type**: `ERROR`
- **Priority**: `HIGH`
- **Recipients**: Admin accounts
- **Contains**: Payment ID, student name, amount, currency, error message, payment method
- **Action URL**: `/payments/{paymentId}`

### 6. **Document Generation Notifications** (Already Implemented)

- **Success**: When documents are auto-generated for students
- **Failure**: When document generation fails (template errors, missing data)
- **Type**: `SUCCESS` or `ERROR`
- **Priority**: `NORMAL` (success) or `HIGH` (failure)

---

## API Endpoints

### 1. Get All Notifications

**GET** `/api/v1/notifications`

Retrieve paginated notifications for the authenticated user with optional filtering.

#### Query Parameters (Get All Notifications)

| Parameter   | Type    | Required | Default | Description                    |
| ----------- | ------- | -------- | ------- | ------------------------------ |
| page        | number  | No       | 1       | Page number (1-indexed)        |
| pageSize    | number  | No       | 20      | Items per page                 |
| type        | string  | No       | -       | Filter by NotificationType     |
| priority    | string  | No       | -       | Filter by NotificationPriority |
| is_read     | boolean | No       | -       | Filter by read status          |
| is_archived | boolean | No       | false   | Include archived notifications |

#### Request Example (Get All Notifications)

```bash
GET /api/v1/notifications?page=1&pageSize=20&type=ERROR&priority=URGENT&is_read=false
Authorization: Bearer <token>
Accept-Language: en
```

#### Response (Get All Notifications)

```json
{
  "success": true,
  "message": "Notifications retrieved successfully",
  "data": {
    "notifications": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "account_id": "123e4567-e89b-12d3-a456-426614174000",
        "type": "ERROR",
        "title": "Critical System Error",
        "message": "System error detected in POST /api/students: InternalServerError - Database connection timeout",
        "priority": "URGENT",
        "entity_type": "system",
        "entity_id": "error-1732556400000",
        "action_url": "/admin/system/logs",
        "metadata": {
          "errorType": "InternalServerError",
          "errorMessage": "Database connection timeout",
          "stackTrace": "Error: Database connection timeout\n    at ...",
          "affectedResource": "POST /api/students",
          "method": "POST",
          "path": "/api/students",
          "statusCode": 500,
          "ip": "192.168.1.1",
          "timestamp": "2025-11-25T14:30:00.000Z"
        },
        "is_read": false,
        "read_at": null,
        "is_archived": false,
        "archived_at": null,
        "created_at": "2025-11-25T14:30:00.000Z",
        "updated_at": "2025-11-25T14:30:00.000Z",
        "expires_at": "2026-02-23T14:30:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "totalItems": 3,
      "totalPages": 1,
      "hasMore": false
    }
  }
}
```

---

### 2. Get Unread Count

**GET** `/api/v1/notifications/unread-count`

Get the count of unread notifications for badge display.

#### Request Example (Get Unread Count)

```bash
GET /api/v1/notifications/unread-count
Authorization: Bearer <token>
```

#### Response (Get Unread Count)

```json
{
  "success": true,
  "message": "Unread notification count retrieved successfully",
  "data": {
    "unreadCount": 5
  }
}
```

---

### 3. Get Notification Statistics

**GET** `/api/v1/notifications/stats`

Get comprehensive statistics about notifications (useful for admin dashboards).

#### Response Example (Get Notification Statistics)

```json
{
  "success": true,
  "message": "Notification statistics retrieved successfully",
  "data": {
    "totalNotifications": 127,
    "unreadNotifications": 5,
    "archivedNotifications": 12,
    "byType": [
      { "type": "ERROR", "count": 23 },
      { "type": "SYSTEM", "count": 15 },
      { "type": "DOCUMENT", "count": 45 },
      { "type": "WARNING", "count": 12 },
      { "type": "SUCCESS", "count": 32 }
    ],
    "byPriority": [
      { "priority": "URGENT", "count": 8 },
      { "priority": "HIGH", "count": 35 },
      { "priority": "NORMAL", "count": 70 },
      { "priority": "LOW", "count": 14 }
    ]
  }
}
```

---

### 4. Mark Notification as Read

**PATCH** `/api/v1/notifications/:id/read`

#### Response

```json
{
  "success": true,
  "message": "Notification marked as read",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "is_read": true,
    "read_at": "2025-11-25T15:00:00.000Z"
  }
}
```

---

### 5. Mark All Notifications as Read

**PATCH** `/api/v1/notifications/read-all`

#### Response (Mark All Notifications as Read)

```json
{
  "success": true,
  "message": "All notifications marked as read",
  "data": {
    "count": 5
  }
}
```

---

**PATCH** `/api/v1/notifications/:id/archive`

#### Response (Archive Notification)

**PATCH** `/api/v1/notifications/:id/archive`

```json
{
  "success": true,
  "message": "Notification archived successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "is_archived": true,
    "archived_at": "2025-11-25T15:30:00.000Z"
  }
}
```

**DELETE** `/api/v1/notifications/:id`

#### Response (Delete Single Notification)

### 7. Delete Single Notification

**DELETE** `/api/v1/notifications/:id`

```json
{
  "success": true,
  "message": "Notification deleted successfully",
  "data": null
}
```

**⚠️ Warning**: This action cannot be undone.

#### Response (Delete All Notifications)

### 8. Delete All Notifications

**DELETE** `/api/v1/notifications`

**⚠️ Warning**: This action cannot be undone.

```json
{
  "success": true,
  "message": "All notifications deleted successfully",
  "data": {
    "count": 127
  }
}
```

---

## Notification Types & Examples

### For Admin/User Accounts

#### 1. System Error

```json
{
  "type": "ERROR",
  "title": "Critical System Error",
  "message": "System error detected in GET /api/documents: TypeError - Cannot read property 'id' of undefined",
  "priority": "URGENT",
  "entity_type": "system",
  "action_url": "/admin/system/logs",
  "metadata": {
    "errorType": "TypeError",
    "errorMessage": "Cannot read property 'id' of undefined",
    "stackTrace": "...",
    "affectedResource": "GET /api/documents",
    "method": "GET",
    "path": "/api/documents",
    "statusCode": 500
  }
}
```

#### 2. Job Failure

```json
{
  "type": "ERROR",
  "title": "Scheduled Job Failed",
  "message": "Job 'Notification Cleanup' failed with error: Connection timeout",
  "priority": "HIGH",
  "entity_type": "job",
  "action_url": "/admin/system/jobs",
  "metadata": {
    "jobName": "Notification Cleanup",
    "errorMessage": "Connection timeout",
    "nextRunTime": "Tomorrow at 01:00 UTC",
    "failedAt": "2025-11-25T01:00:00.000Z"
  }
}
```

#### 3. Security Alert

```json
{
  "type": "WARNING",
  "title": "Security Alert",
  "message": "Security alert: Multiple Failed Login Attempts - 5 failed login attempts detected from IP 192.168.1.100",
  "priority": "URGENT",
  "entity_type": "security",
  "action_url": "/admin/audit-logs",
  "metadata": {
    "alertType": "Multiple Failed Login Attempts",
    "description": "5 failed login attempts detected from IP 192.168.1.100",
    "ipAddress": "192.168.1.100",
    "detectedAt": "2025-11-25T16:00:00.000Z"
  }
}
```

#### 4. Bulk Operation (Success)

```json
{
  "type": "SUCCESS",
  "title": "Bulk Operation Completed",
  "message": "Bulk Update completed successfully: 50 Students processed",
  "priority": "NORMAL",
  "entity_type": "student",
  "metadata": {
    "operationType": "Bulk Update",
    "totalRecords": 50,
    "successCount": 50,
    "failureCount": 0,
    "entityType": "Students",
    "completedAt": "2025-11-25T16:30:00.000Z"
  }
}
```

#### 5. Bulk Operation (Partial Failure)

```json
{
  "type": "WARNING",
  "title": "Bulk Operation Completed with Errors",
  "message": "Bulk Delete completed: 45 Invoices succeeded, 5 failed",
  "priority": "HIGH",
  "entity_type": "invoice",
  "metadata": {
    "operationType": "Bulk Delete",
    "totalRecords": 50,
    "successCount": 45,
    "failureCount": 5,
    "entityType": "Invoices"
  }
}
```

#### 6. Payment Processing Failure

```json
{
  "type": "ERROR",
  "title": "Payment Processing Failed",
  "message": "Payment PAY-12345 for John Doe (150.00 EUR) failed: Card declined",
  "priority": "HIGH",
  "entity_type": "payment",
  "entity_id": "PAY-12345",
  "action_url": "/payments/PAY-12345",
  "metadata": {
    "paymentId": "PAY-12345",
    "studentName": "John Doe",
    "amount": 150.0,
    "currency": "EUR",
    "errorMessage": "Card declined",
    "paymentMethod": "Credit Card",
    "failedAt": "2025-11-25T17:00:00.000Z"
  }
}
```

#### 7. Document Generation Failure

```json
{
  "type": "ERROR",
  "title": "Document Generation Failed",
  "message": "Failed to generate document from template 'Training Contract' for student Max Mustermann",
  "priority": "HIGH",
  "entity_type": "document",
  "entity_id": "student-456",
  "action_url": "/students/student-456/documents",
  "metadata": {
    "studentName": "Max Mustermann",
    "templateName": "Training Contract",
    "errorMessage": "Template rendering failed: Missing required field 'price_list_id'"
  }
}
```

---

## Frontend Integration Guide

### 1. Priority-Based UI Styling

```typescript
function getNotificationStyle(priority: NotificationPriority, type: NotificationType) {
  // Priority colors
  const priorityColors = {
    URGENT: "bg-red-50 border-red-500 text-red-900",
    HIGH: "bg-orange-50 border-orange-500 text-orange-900",
    NORMAL: "bg-blue-50 border-blue-500 text-blue-900",
    LOW: "bg-gray-50 border-gray-500 text-gray-900",
  };

  // Type icons
  const typeIcons = {
    ERROR: "❌",
    WARNING: "⚠️",
    SUCCESS: "✅",
    SYSTEM: "🔧",
    DOCUMENT: "📄",
  };

  return {
    className: priorityColors[priority],
    icon: typeIcons[type],
  };
}
```

### 2. Admin Dashboard Notification Widget

```typescript
async function fetchCriticalNotifications() {
  const response = await fetch('/api/v1/notifications?type=ERROR&priority=URGENT&is_read=false', {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const data = await response.json();
  return data.data.notifications;
}

// Display in admin dashboard
<NotificationWidget>
  <Badge count={criticalCount} color="red">Critical</Badge>
  <NotificationList items={criticalNotifications} />
</NotificationWidget>
```

### 3. Real-time Badge Counter

```typescript
// Poll for unread count every 30 seconds
setInterval(async () => {
  const response = await fetch("/api/v1/notifications/unread-count");
  const data = await response.json();
  updateBadge(data.data.unreadCount);
}, 30000);
```

### 4. Notification Action Handler

```typescript
function handleNotificationClick(notification: Notification) {
  // Mark as read
  await markAsRead(notification.id);

  // Navigate to action URL
  if (notification.action_url) {
    router.push(notification.action_url);
  }

  // Show metadata in detail view for URGENT/HIGH priority
  if (["URGENT", "HIGH"].includes(notification.priority)) {
    showDetailModal(notification);
  }
}
```

---

## Data Retention

- **Auto-Expiration**: Notifications automatically expire after **90 days** from creation
- **Cleanup Job**: Runs daily at **01:00 UTC** to delete expired notifications
- **Manual Deletion**: Users can delete notifications anytime via API
- **Archiving**: Archived notifications are hidden from default views but retained until expiration

---

## Internationalization (i18n)

All notification responses support English (EN) and German (DE) via the `Accept-Language` header.

```bash
# English
GET /api/v1/notifications
Accept-Language: en

# German
GET /api/v1/notifications
Accept-Language: de
```

---

## TypeScript Types

```typescript
export interface Notification {
  id: string;
  account_id: string;
  type: NotificationType;
  title: string;
  message: string;
  priority: NotificationPriority;
  entity_type?: string;
  entity_id?: string;
  action_url?: string;
  metadata?: Record<string, any>;
  is_read: boolean;
  read_at?: string;
  is_archived: boolean;
  archived_at?: string;
  created_at: string;
  updated_at: string;
  expires_at?: string;
}

export enum NotificationType {
  SYSTEM = "SYSTEM",
  DOCUMENT = "DOCUMENT",
  APPOINTMENT = "APPOINTMENT",
  PAYMENT = "PAYMENT",
  STUDENT = "STUDENT",
  INSTRUCTOR = "INSTRUCTOR",
  COURSE = "COURSE",
  EXAM = "EXAM",
  WARNING = "WARNING",
  SUCCESS = "SUCCESS",
  ERROR = "ERROR",
  INFO = "INFO",
}

export enum NotificationPriority {
  LOW = "LOW",
  NORMAL = "NORMAL",
  HIGH = "HIGH",
  URGENT = "URGENT",
}
```

---

## Future Enhancements (Planned)

1. **Real-time Updates**: WebSocket/Server-Sent Events for instant notifications
2. **Email Integration**: Send critical notifications via email
3. **Push Notifications**: Browser/mobile push notification support
4. **Notification Channels**: Users can subscribe to specific notification types
5. **Notification Preferences**: User settings for notification types and delivery methods
6. **Student/Instructor Notifications**: Appointment reminders, exam schedules, payment notifications

---

**Last Updated**: November 25, 2025  
**API Version**: v1  
**Backend**: Express.js + Prisma ORM + PostgreSQL
