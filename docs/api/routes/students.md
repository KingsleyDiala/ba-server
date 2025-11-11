# Student Routes

This file contains the implementation of the student routes for the application.

## Table of Contents

- [Get a Student](#get-student)
- [Get all Students](#get-students)
- [Register Student](#register-student)
- [Update Student](#update-student)
- [Delete Student](#delete-student)
- [Get Student Documents](#get-student-documents)
- [Check Student Document Status](#check-student-document-status)
- [Generate Missing Documents (Failsafe)](#generate-missing-documents-failsafe)
- [Generate Specific Documents](#generate-specific-documents)
- [Generate Single Document by Template](#generate-single-document-by-template)
- [Sign Student Document](#sign-student-document)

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

---

## Additional Notes on Signing Student Document

**Endpoint:** `POST api/v1/fahrschule/students/:studentId/documents/:documentId/sign`

**Access:** Private

**Permissions Required:** `SIGN_DOCUMENTS`

This endpoint allows students (or authorized users) to sign a student document by uploading a signature file.

**Request Parameters:**

- `studentId`: The UUID of the student who owns the document
- `documentId`: The UUID of the document to be signed

**Request Body:**

This endpoint expects a multipart/form-data request with the following file upload:

- `signature`: An image file containing the signature (required)
  - **Supported formats:** PNG, JPG, JPEG, GIF, BMP, WebP
  - **Max file size:** 5MB
  - **Content-Type:** `image/*`

**Response:**

```json
{
  "success": true,
  "message": "Document signed successfully",
  "data": {
    "id": "document-uuid",
    "status": "SIGNED",
    "signature_url": "https://...",
    "signed_at": "2025-08-31T10:30:00Z",
    "signed_by": "account-uuid"
    // ... other document properties
  }
}
```

**Error Responses:**

- `400 Bad Request`: Missing signature file or invalid file format
- `401 Unauthorized`: Authentication required
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Student or document not found
- `422 Unprocessable Entity`: Invalid student ID or document ID format

**Example Usage:**

```bash
curl -X POST \
  "https://api.example.com/api/v1/fahrschule/students/123e4567-e89b-12d3-a456-426614174000/documents/987fcdeb-51a2-43d1-b5f8-123456789012/sign" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: multipart/form-data" \
  -F "signature=@signature.png"
```

**Notes:**

- The document must be in `GENERATED` status to be signed
- Only users with `SIGN_DOCUMENTS` permission can access this endpoint
- The signature file is stored securely and associated with the document
- Once signed, the document status changes to `SIGNED`
- An audit log entry is created for the signing action

---

## Get Student Documents

**Endpoint:** `GET api/v1/fahrschule/students/:studentId/documents`

**Access:** Private

**Permissions Required:** `READ_DOCUMENTS`

This endpoint retrieves all documents associated with a specific student.

**Request Parameters:**

- `studentId`: The UUID of the student

**Query Parameters:**

- `status`: Filter by document status (optional)
- `page`: Page number for pagination (default: 1)
- `limit`: Number of documents per page (default: 20)

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "document-uuid",
      "template_id": "template-uuid",
      "document_type": "AUSBILDUNGSVERTRAG",
      "status": "GENERATED",
      "created_at": "2025-08-31T10:30:00Z",
      "expires_at": "2025-12-31T23:59:59Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 5,
    "totalPages": 1
  }
}
```

---

## Check Student Document Status

**Endpoint:** `GET api/v1/fahrschule/students/:studentId/documents/status`

**Access:** Private

**Permissions Required:** `READ_DOCUMENTS`

This endpoint provides a comprehensive overview of a student's document status, including missing documents and actionable items.

**Request Parameters:**

- `studentId`: The UUID of the student

**Response:**

```json
{
  "success": true,
  "data": {
    "studentId": "student-uuid",
    "studentName": "John Doe",
    "summary": {
      "totalDocuments": 3,
      "expectedTemplates": 5,
      "missingDocuments": 2,
      "awaitingSignature": 1,
      "needsAttention": true
    },
    "documentsByStatus": {
      "DRAFT": [],
      "GENERATED": [
        {
          "id": "doc-uuid",
          "document_type": "AUSBILDUNGSVERTRAG",
          "status": "GENERATED"
        }
      ],
      "SIGNED": [],
      "COMPLETED": [],
      "ARCHIVED": [],
      "EXPIRED": []
    },
    "missingTemplates": [
      {
        "id": "template-uuid",
        "name": "Privacy Policy",
        "document_type": "DATENSCHUTZ",
        "description": "GDPR compliance document"
      }
    ],
    "actions": {
      "generateMissing": "POST /api/v1/fahrschule/students/student-uuid/documents/generate",
      "signDocuments": [
        {
          "documentId": "doc-uuid",
          "endpoint": "/api/v1/fahrschule/students/student-uuid/documents/doc-uuid/sign"
        }
      ]
    }
  }
}
```

---

## Generate Missing Documents (Failsafe)

**Endpoint:** `POST api/v1/fahrschule/students/:studentId/documents/generate`

**Access:** Private

**Permissions Required:** `CREATE_DOCUMENTS`

This is the **enhanced failsafe endpoint** that supports both bulk and specific document generation. It can generate all missing documents or only specific ones based on template IDs.

**Request Parameters:**

- `studentId`: The UUID of the student

**Request Body (Optional):**

```json
{
  "templateIds": ["template-uuid-1", "template-uuid-2"],
  "skipExisting": true,
  "forceRegenerate": false,
  "customVariables": {
    "custom_field": "custom_value"
  }
}
```

**Request Body Parameters:**

- `templateIds` (array, optional): Array of template UUIDs to generate. If omitted, generates all missing documents
- `skipExisting` (boolean, optional): Skip templates that already have documents. Default: `true`
- `forceRegenerate` (boolean, optional): Regenerate documents even if they exist (archives old ones). Default: `false`
- `customVariables` (object, optional): Custom variables to merge with template variables

### Bulk Generation (All Missing Documents)

**Request Body:** Empty or omit entirely

**Response:**

```json
{
  "success": true,
  "message": "Successfully generated 2 documents for student",
  "data": {
    "studentId": "student-uuid",
    "type": "bulk",
    "generatedDocuments": [
      {
        "id": "new-doc-uuid-1",
        "template_id": "template-uuid-1",
        "document_type": "DATENSCHUTZ",
        "status": "GENERATED",
        "created_at": "2025-08-31T10:30:00Z"
      }
    ],
    "count": 2
  }
}
```

### Specific Document Generation

**Request Body:**

```json
{
  "templateIds": ["template-uuid-1", "template-uuid-3"],
  "skipExisting": false,
  "customVariables": {
    "student_grade": "A",
    "special_notes": "Express processing"
  }
}
```

**Response:**

```json
{
  "success": true,
  "message": "Document generation completed",
  "data": {
    "studentId": "student-uuid",
    "type": "specific",
    "generated": [
      {
        "id": "new-doc-uuid",
        "template_id": "template-uuid-1",
        "document_type": "AUSBILDUNGSVERTRAG",
        "status": "GENERATED",
        "created_at": "2025-08-31T10:30:00Z"
      }
    ],
    "skipped": [
      {
        "templateId": "template-uuid-3",
        "templateName": "Privacy Policy",
        "existingDocumentId": "existing-doc-uuid",
        "reason": "Document already exists"
      }
    ],
    "errors": [],
    "missingTemplates": [],
    "summary": {
      "requested": 2,
      "generated": 1,
      "skipped": 1,
      "errors": 0,
      "missingTemplates": 0
    }
  }
}
```

---

## Generate Specific Documents

This is the same endpoint as above but specifically using the request body to target specific templates. See the **Specific Document Generation** section above for details.

---

## Generate Single Document by Template

**Endpoint:** `POST api/v1/fahrschule/students/:studentId/documents/generate/:templateId`

**Access:** Private

**Permissions Required:** `CREATE_DOCUMENTS`

This endpoint generates a single document for a specific template. Useful when you need to generate or regenerate just one document type.

**Request Parameters:**

- `studentId`: The UUID of the student
- `templateId`: The UUID of the document template

**Request Body (Optional):**

```json
{
  "forceRegenerate": true,
  "customVariables": {
    "priority": "urgent",
    "notes": "Expedited processing requested"
  }
}
```

**Request Body Parameters:**

- `forceRegenerate` (boolean, optional): Regenerate document even if it exists. Default: `false`
- `customVariables` (object, optional): Custom variables to merge with template variables

### Successful Generation Response

```json
{
  "success": true,
  "message": "Document generated successfully",
  "data": {
    "studentId": "student-uuid",
    "templateId": "template-uuid",
    "document": {
      "id": "new-doc-uuid",
      "template_id": "template-uuid",
      "document_type": "AUSBILDUNGSVERTRAG",
      "status": "GENERATED",
      "created_at": "2025-08-31T10:30:00Z"
    },
    "wasRegenerated": false
  }
}
```

### Document Already Exists Response

```json
{
  "success": true,
  "message": "Document already exists",
  "data": {
    "studentId": "student-uuid",
    "templateId": "template-uuid",
    "skipped": {
      "reason": "Document already exists",
      "existingDocumentId": "existing-doc-uuid"
    },
    "hint": "Use forceRegenerate: true in request body to regenerate existing document"
  }
}
```

**Use Cases:**

- Generate a specific document type for a student
- Regenerate a document with updated template or custom variables
- Test document generation for a specific template
- Handle individual document requests from administrative interface

**Example Usage:**

```bash
# Generate new document
curl -X POST
  "https://api.example.com/api/v1/fahrschule/students/student-uuid/documents/generate/template-uuid"
  -H "Authorization: Bearer YOUR_TOKEN"
  -H "Content-Type: application/json"

# Regenerate existing document with custom variables
curl -X POST
  "https://api.example.com/api/v1/fahrschule/students/student-uuid/documents/generate/template-uuid"
  -H "Authorization: Bearer YOUR_TOKEN"
  -H "Content-Type: application/json"
  -d '{
    "forceRegenerate": true,
    "customVariables": {
      "urgency": "high",
      "custom_message": "Rush order"
    }
  }'
```

---

## Sign Student Document

**Endpoint:** `POST api/v1/fahrschule/students/:studentId/documents/:documentId/sign`

- Once signed, the document status changes to `SIGNED`
- An audit log entry is created for the signing action
