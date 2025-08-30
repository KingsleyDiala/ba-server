# Document Management API Reference

## Base URL

```link
https://localhost:8000/api/v1/documents
```

## Authentication

All endpoints require authentication. Include the JWT token in the Cookies:

```http
cookies
```

## Response Format

### Success Response

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {...},
  "pagination": {...} // For paginated responses
}
```

### Error Response

```json
{
  "success": false,
  "message": "Error description",
  "errors": [...] // Validation errors if applicable
}
```

## Document Templates

### Create Document Template

**Endpoint:** `POST /templates`

**Description:** Create a new document template for the driving school.

**Request Body:**

```json
{
  "name": "Ausbildungsvertrag Standard",
  "description": "Standard contract for driving school training",
  "document_type": "AUSBILDUNGSVERTRAG",
  "template_content": "<html>...</html>",
  "template_variables": {
    "contract": {
      "license_class": "B"
    },
    "pricing": {
      "basic_fee": 450.0
    }
  },
  "version": "1.0",
  "is_required": true,
  "legal_basis": "§ 6 Fahrlehrergesetz (FahrlG)",
  "retention_period_days": 3650,
  "auto_generate": true,
  "requires_signature": true,
  "priority": "HIGH",
  "branch_id": "branch-uuid",
  "applicable_classes": ["class-uuid-1", "class-uuid-2"]
}
```

**Response:**

```json
{
  "success": true,
  "message": "Document template created successfully",
  "data": {
    "id": "template-uuid",
    "name": "Ausbildungsvertrag Standard",
    "document_type": "AUSBILDUNGSVERTRAG",
    "status": "ACTIVE",
    "created_at": "2025-08-30T10:00:00Z",
    "updated_at": "2025-08-30T10:00:00Z"
  }
}
```

### Get Document Templates

**Endpoint:** `GET /templates`

**Description:** Retrieve document templates with optional filtering.

**Query Parameters:**

- `branch_id` (string, optional): Filter by branch
- `document_type` (string, optional): Filter by document type
- `status` (string, optional): Filter by status (ACTIVE, INACTIVE, ARCHIVED, DRAFT)
- `is_required` (boolean, optional): Filter by required status
- `page` (number, optional): Page number (default: 1)
- `limit` (number, optional): Items per page (default: 20, max: 100)

**Example Request:**

```http
GET /templates?document_type=AUSBILDUNGSVERTRAG&status=ACTIVE&page=1&limit=10
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "template-uuid",
      "name": "Ausbildungsvertrag Standard",
      "document_type": "AUSBILDUNGSVERTRAG",
      "status": "ACTIVE",
      "is_required": true,
      "auto_generate": true,
      "requires_signature": true,
      "priority": "HIGH",
      "branch": {
        "id": "branch-uuid",
        "name": "Hauptfiliale"
      },
      "template_versions": [
        {
          "version": "1.0",
          "is_active": true,
          "created_at": "2025-08-30T10:00:00Z"
        }
      ],
      "_count": {
        "student_documents": 25
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 8,
    "pages": 1
  }
}
```

### Update Document Template

**Endpoint:** `PUT /templates/:id`

**Description:** Update an existing document template. Creates a new version if content or variables change.

**Path Parameters:**

- `id` (string, required): Template UUID

**Request Body:** (All fields optional)

```json
{
  "name": "Updated Template Name",
  "description": "Updated description",
  "template_content": "<html>...</html>",
  "template_variables": {...},
  "version": "1.1",
  "status": "ACTIVE",
  "is_required": false,
  "legal_basis": "Updated legal basis",
  "retention_period_days": 1825,
  "auto_generate": false,
  "requires_signature": true,
  "priority": "MEDIUM",
  "applicable_classes": ["class-uuid"]
}
```

**Response:**

```json
{
  "success": true,
  "message": "Document template updated successfully",
  "data": {
    "id": "template-uuid",
    "name": "Updated Template Name",
    "version": "1.1",
    "updated_at": "2025-08-30T11:00:00Z"
  }
}
```

### Delete Document Template

**Endpoint:** `DELETE /templates/:id`

**Description:** Soft delete a document template. Cannot delete templates with active student documents.

**Path Parameters:**

- `id` (string, required): Template UUID

**Response:**

```json
{
  "success": true,
  "message": "Document template deleted successfully"
}
```

## Student Documents

### Generate Student Document

**Endpoint:** `POST /generate`

**Description:** Generate a new document for a student based on a template.

**Request Body:**

```json
{
  "student_id": "student-123",
  "template_id": "template-uuid",
  "variables_data": {
    "contract": {
      "license_class": "B"
    },
    "pricing": {
      "basic_fee": 450.0,
      "driving_lesson_price": 65.0
    },
    "payment": {
      "terms": "monatlich"
    }
  },
  "notes": "Generated for new student registration"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Document generated successfully",
  "data": {
    "id": "document-uuid",
    "student_id": "student-123",
    "template_id": "template-uuid",
    "document_name": "Ausbildungsvertrag - Max Mustermann",
    "document_type": "AUSBILDUNGSVERTRAG",
    "status": "GENERATED",
    "generated_at": "2025-08-30T12:00:00Z",
    "expires_at": "2035-08-30T12:00:00Z",
    "pdf_file": {
      "id": "file-uuid",
      "file_name": "ausbildungsvertrag_1693406400.pdf",
      "size": 245760,
      "url": "https://s3.amazonaws.com/bucket/documents/..."
    },
    "requires_signature": true,
    "version_used": "1.0"
  }
}
```

### Get Student Documents

**Endpoint:** `GET /student-documents`

**Description:** Retrieve student documents with filtering and pagination.

**Query Parameters:**

- `student_id` (string, optional): Filter by student
- `template_id` (string, optional): Filter by template
- `document_type` (string, optional): Filter by document type
- `status` (string, optional): Filter by status
- `branch_id` (string, optional): Filter by branch
- `created_from` (string, optional): Filter from date (ISO 8601)
- `created_to` (string, optional): Filter to date (ISO 8601)
- `expires_from` (string, optional): Filter expiry from date
- `expires_to` (string, optional): Filter expiry to date
- `page` (number, optional): Page number
- `limit` (number, optional): Items per page

**Example Request:**

```http
GET /student-documents?student_id=student-123&status=GENERATED&page=1&limit=20
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "document-uuid",
      "document_name": "Ausbildungsvertrag - Max Mustermann",
      "document_type": "AUSBILDUNGSVERTRAG",
      "status": "GENERATED",
      "created_at": "2025-08-30T12:00:00Z",
      "generated_at": "2025-08-30T12:00:00Z",
      "expires_at": "2035-08-30T12:00:00Z",
      "student": {
        "user": {
          "first_name": "Max",
          "last_name": "Mustermann",
          "email": "max@example.com"
        },
        "branch": {
          "name": "Hauptfiliale"
        }
      },
      "template": {
        "name": "Ausbildungsvertrag Standard",
        "document_type": "AUSBILDUNGSVERTRAG",
        "requires_signature": true
      },
      "pdf_file": {
        "id": "file-uuid",
        "file_name": "ausbildungsvertrag_1693406400.pdf",
        "size": 245760
      },
      "signature_file": null
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 5,
    "pages": 1
  }
}
```

### Sign Document

**Endpoint:** `POST /:id/sign`

**Description:** Add a digital signature to a student document.

**Path Parameters:**

- `id` (string, required): Document UUID

**Request:** Multipart form data

- `signature` (file, required): Image file of the signature

**Content-Type:** `multipart/form-data`

**Response:**

```json
{
  "success": true,
  "message": "Document signed successfully",
  "data": {
    "id": "document-uuid",
    "status": "SIGNED",
    "signed_at": "2025-08-30T13:00:00Z",
    "signature_file": {
      "id": "signature-file-uuid",
      "file_name": "signature_1693410000.png",
      "size": 15360
    }
  }
}
```

### Download Document

**Endpoint:** `GET /:id/download`

**Description:** Get a signed download URL for a document PDF.

**Path Parameters:**

- `id` (string, required): Document UUID

**Response:**

```json
{
  "success": true,
  "data": {
    "download_url": "https://s3.amazonaws.com/bucket/documents/file.pdf?AWSAccessKeyId=...&Expires=1693413600&Signature=..."
  }
}
```

### Auto-generate Documents for Student

**Endpoint:** `POST /auto-generate/:studentId`

**Description:** Automatically generate all required documents for a new student.

**Path Parameters:**

- `studentId` (string, required): Student ID

**Response:**

```json
{
  "success": true,
  "message": "Auto-generated 3 documents for student",
  "data": [
    {
      "id": "document-uuid-1",
      "document_name": "Ausbildungsvertrag - Max Mustermann",
      "document_type": "AUSBILDUNGSVERTRAG",
      "status": "GENERATED"
    },
    {
      "id": "document-uuid-2",
      "document_name": "AGB - Max Mustermann",
      "document_type": "AGB",
      "status": "GENERATED"
    },
    {
      "id": "document-uuid-3",
      "document_name": "Datenschutzerklärung - Max Mustermann",
      "document_type": "DATENSCHUTZ",
      "status": "GENERATED"
    }
  ]
}
```

## Compliance & Management

### Get Expiring Documents

**Endpoint:** `GET /expiring`

**Description:** Get documents that will expire within a specified number of days.

**Query Parameters:**

- `days_ahead` (number, optional): Number of days to look ahead (default: 30, max: 365)

**Example Request:**

```http
GET /expiring?days_ahead=60
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "document-uuid",
      "document_name": "Ausbildungsvertrag - Max Mustermann",
      "document_type": "AUSBILDUNGSVERTRAG",
      "status": "SIGNED",
      "expires_at": "2025-10-30T12:00:00Z",
      "student": {
        "user": {
          "first_name": "Max",
          "last_name": "Mustermann",
          "email": "max@example.com"
        },
        "branch": {
          "name": "Hauptfiliale"
        }
      },
      "template": {
        "name": "Ausbildungsvertrag Standard",
        "document_type": "AUSBILDUNGSVERTRAG"
      }
    }
  ]
}
```

### GDPR Data Export

**Endpoint:** `GET /export/:studentId`

**Description:** Export all document data for a student (GDPR compliance).

**Path Parameters:**

- `studentId` (string, required): Student ID

**Response:**

```json
{
  "success": true,
  "data": {
    "student_id": "student-123",
    "documents": [
      {
        "id": "document-uuid",
        "document_name": "Ausbildungsvertrag - Max Mustermann",
        "document_type": "AUSBILDUNGSVERTRAG",
        "status": "SIGNED",
        "created_at": "2025-08-30T12:00:00Z",
        "generated_at": "2025-08-30T12:00:00Z",
        "signed_at": "2025-08-30T13:00:00Z",
        "expires_at": "2035-08-30T12:00:00Z",
        "gdpr_consent_given": true,
        "gdpr_consent_at": "2025-08-30T12:00:00Z",
        "template": {
          "name": "Ausbildungsvertrag Standard",
          "version": "1.0"
        },
        "audit_trail": [
          {
            "id": "audit-uuid-1",
            "action": "GENERATED",
            "new_status": "GENERATED",
            "performed_by": "admin-uuid",
            "created_at": "2025-08-30T12:00:00Z",
            "notes": "Document generated from template"
          },
          {
            "id": "audit-uuid-2",
            "action": "SIGNED",
            "old_status": "GENERATED",
            "new_status": "SIGNED",
            "performed_by": "student-uuid",
            "created_at": "2025-08-30T13:00:00Z",
            "notes": "Document digitally signed"
          }
        ]
      }
    ],
    "exported_at": "2025-08-30T14:00:00Z"
  }
}
```

## Error Codes

### HTTP Status Codes

- `200 OK` - Request successful
- `201 Created` - Resource created successfully
- `400 Bad Request` - Invalid request data
- `401 Unauthorized` - Authentication required
- `403 Forbidden` - Insufficient permissions
- `404 Not Found` - Resource not found
- `409 Conflict` - Resource already exists
- `422 Unprocessable Entity` - Validation errors
- `500 Internal Server Error` - Server error

### Common Error Messages

#### Validation Errors

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "document_type",
      "message": "Invalid document type",
      "value": "INVALID_TYPE"
    },
    {
      "field": "template_content",
      "message": "Template content is required"
    }
  ]
}
```

#### Business Logic Errors

```json
{
  "success": false,
  "message": "Active document already exists for this student and template"
}
```

```json
{
  "success": false,
  "message": "Document must be in GENERATED status to be signed"
}
```

```json
{
  "success": false,
  "message": "Cannot delete template with active student documents"
}
```

## Rate Limiting

API endpoints are rate limited to prevent abuse:

- **Template operations**: 100 requests per hour
- **Document generation**: 500 requests per hour
- **Document downloads**: 1000 requests per hour
- **General queries**: 2000 requests per hour

Rate limit headers are included in responses:

```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1693414800
```

## WebHooks (Future Enhancement)

Future versions will support webhooks for real-time notifications:

- Document generated
- Document signed
- Document expired
- Template updated

## SDK Examples

### JavaScript/TypeScript

```typescript
import { DocumentAPI } from "@driving-school/api-client";

const api = new DocumentAPI({
  baseURL: "https://your-domain.com/api/documents",
  apiKey: "your-api-key",
});

// Generate document
const document = await api.generateDocument({
  student_id: "student-123",
  template_id: "template-uuid",
  variables_data: {
    contract: { license_class: "B" },
  },
});

// Get documents
const documents = await api.getStudentDocuments({
  student_id: "student-123",
  status: "GENERATED",
});
```

### cURL Examples

#### Create Template

```bash
curl -X POST "https://your-domain.com/api/documents/templates" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Template",
    "document_type": "AUSBILDUNGSVERTRAG",
    "template_content": "<html>...</html>",
    "version": "1.0"
  }'
```

#### Generate Document

```bash
curl -X POST "https://your-domain.com/api/documents/generate" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "student_id": "student-123",
    "template_id": "template-uuid",
    "variables_data": {}
  }'
```

#### Sign Document (cURL Example)

```bash
curl -X POST "https://your-domain.com/api/documents/{id}/sign" \
  -H "Authorization: Bearer <token>" \
  -F "signature=@signature.png"
```
