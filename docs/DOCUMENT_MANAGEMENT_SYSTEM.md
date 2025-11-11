# Document Management System

## Overview

The Document Management System is a comprehensive solution for managing German driving school documents in compliance with EU GDPR and German legal requirements. It provides automated document generation, digital signatures, secure storage, and complete audit trails.

## Table of Contents

1. [System Architecture](#system-architecture)
2. [Database Schema](#database-schema)
3. [Document Types](#document-types)
4. [API Endpoints](#api-endpoints)
5. [Template System](#template-system)
6. [Security & Compliance](#security--compliance)
7. [Installation & Setup](#installation--setup)
8. [Usage Examples](#usage-examples)
9. [Troubleshooting](#troubleshooting)

## System Architecture

The document management system follows a layered architecture:

```sdf
┌─────────────────────────────────────────────────────────┐
│                    API Layer                            │
│  ┌─────────────────┐  ┌──────────────────────────────┐  │
│  │   Routes        │  │      Controllers             │  │
│  │   Validation    │  │      Error Handling          │  │
│  └─────────────────┘  └──────────────────────────────┘  │
├─────────────────────────────────────────────────────────┤
│                  Service Layer                          │
│  ┌─────────────────┐  ┌─────────────┐  ┌─────────────┐  │
│  │ Document Service│  │ PDF Service │  │ S3 Service  │  │
│  │ Audit Service   │  │ Email Svc   │  │             │  │
│  └─────────────────┘  └─────────────┘  └─────────────┘  │
├─────────────────────────────────────────────────────────┤
│                  Data Layer                             │
│  ┌─────────────────┐  ┌─────────────┐  ┌─────────────┐  │
│  │   PostgreSQL    │  │   AWS S3    │  │   Prisma    │  │
│  │   Database      │  │   Storage   │  │    ORM      │  │
│  └─────────────────┘  └─────────────┘  └─────────────┘  │
└─────────────────────────────────────────────────────────┘
```

### Core Components

1. **Document Templates**: Reusable HTML templates with variable substitution
2. **Student Documents**: Generated documents for individual students
3. **PDF Generation**: Puppeteer-based PDF creation with legal formatting
4. **S3 Storage**: Secure private document storage
5. **Audit Logging**: Complete compliance trail
6. **Digital Signatures**: Support for electronic signatures

## Database Schema

### DocumentTemplate

Stores reusable document templates for the driving school.

```typescript
model DocumentTemplate {
  id                    String                   @id @default(uuid())
  name                  String                   @db.VarChar(200)
  description           String?                  @db.VarChar(500)
  document_type         DocumentType             // Enum: AUSBILDUNGSVERTRAG, AGB, etc.
  template_content      String                   // HTML content with placeholders
  template_variables    Json?                    // Variable definitions
  version               String                   @db.VarChar(20)
  status                DocumentTemplateStatus   @default(ACTIVE)
  is_required           Boolean                  @default(false)
  legal_basis           String?                  @db.VarChar(500)
  retention_period_days Int?                     // GDPR compliance
  auto_generate         Boolean                  @default(false)
  requires_signature    Boolean                  @default(false)
  priority              DocumentPriority         @default(MEDIUM)
  branch_id             String?                  // Branch-specific templates
  applicable_classes    String[]                 // Class restrictions
  created_at            DateTime                 @default(now())
  updated_at            DateTime                 @updatedAt
}
```

### StudentDocument

Individual documents generated for students.

```typescript
model StudentDocument {
  id                      String                @id @default(uuid())
  student_id              String
  template_id             String
  document_name           String                @db.VarChar(200)
  document_type           DocumentType
  status                  StudentDocumentStatus @default(DRAFT)
  generated_content       String?               // Final HTML content
  pdf_file_id             String?               // S3 file reference
  variables_data          Json?                 // Student-specific data
  generated_at            DateTime?
  signed_at               DateTime?
  signature_file_id       String?               // Digital signature
  expires_at              DateTime?
  notes                   String?
  gdpr_consent_given      Boolean               @default(false)
  gdpr_consent_at         DateTime?
  version_used            String?               // Template version
  created_at              DateTime              @default(now())
  updated_at              DateTime              @updatedAt
}
```

### DocumentAuditLog

Complete audit trail for compliance.

```typescript
model DocumentAuditLog {
  id                String          @id @default(uuid())
  student_document_id String
  action            String          @db.VarChar(100)
  old_status        StudentDocumentStatus?
  new_status        StudentDocumentStatus?
  changes           Json?
  performed_by      String?         // Account ID
  ip_address        String?
  user_agent        String?
  notes             String?
  created_at        DateTime        @default(now())
}
```

## Document Types

The system supports the following German driving school document types:

### Required Documents (Auto-generated)

1. **AUSBILDUNGSVERTRAG** - Training Contract
   - Legal basis: § 6 Fahrlehrergesetz (FahrlG)
   - Retention: 10 years
   - Requires signature: Yes

2. **AGB** - Terms and Conditions
   - Legal basis: §§ 305 ff. BGB
   - Retention: 3 years
   - Requires signature: No

3. **DATENSCHUTZ** - Privacy Policy
   - Legal basis: Art. 13, 14 EU-DSGVO
   - Retention: 3 years
   - Requires signature: No

     ### Optional Documents

4. **AUSBILDUNGSNACHWEIS** - Training Record
   - Legal basis: § 6 FahrschAusbO
   - Retention: 5 years
   - Requires signature: Yes

5. **PRUEFUNGSANTRAG** - Exam Application
   - Legal basis: § 18 FeV
   - Retention: 3 years
   - Requires signature: Yes

6. **EINVERSTAENDNISERKLAERUNG** - Consent Form
   - Legal basis: §§ 106 ff. BGB
   - Retention: 7 years (minors)
   - Requires signature: Yes

7. **KOSTENVORANSCHLAG** - Cost Estimate
   - Legal basis: § 650 BGB
   - Retention: 3 years
   - Requires signature: No

8. **RECHNUNG** - Invoice
   - Legal basis: UStG
   - Retention: 10 years
   - Requires signature: No

9. **BESCHEINIGUNG** - Certificate
   - Legal basis: FahrschAusbO
   - Retention: 5 years
   - Requires signature: Yes

## API Endpoints

### Document Templates

#### Create Template

```http
POST /api/documents/templates
Content-Type: application/json

{
  "name": "Ausbildungsvertrag Standard",
  "description": "Standard training contract",
  "document_type": "AUSBILDUNGSVERTRAG",
  "template_content": "<html>...</html>",
  "template_variables": {...},
  "version": "1.0",
  "is_required": true,
  "legal_basis": "§ 6 FahrlG",
  "retention_period_days": 3650,
  "auto_generate": true,
  "requires_signature": true,
  "priority": "HIGH"
}
```

#### Get Templates

```http
GET /api/documents/templates?branch_id=uuid&document_type=AUSBILDUNGSVERTRAG&status=ACTIVE&page=1&limit=20
```

#### Update Template

```http
PUT /api/documents/templates/:id
Content-Type: application/json

{
  "name": "Updated Template Name",
  "version": "1.1",
  "template_content": "..."
}
```

#### Delete Template

```http
DELETE /api/documents/templates/:id
```

### Student Documents

#### Generate Document

```http
POST /api/documents/generate
Content-Type: application/json

{
  "student_id": "student_123",
  "template_id": "template_uuid",
  "variables_data": {
    "contract": {
      "license_class": "B"
    },
    "pricing": {
      "basic_fee": 450.00
    }
  },
  "notes": "Generated for new student"
}
```

#### Get Student Documents

```http
GET /api/documents/student-documents?student_id=123&document_type=AUSBILDUNGSVERTRAG&status=GENERATED&page=1&limit=20
```

#### Sign Document

```http
POST /api/documents/:id/sign
Content-Type: multipart/form-data

signature: [image file]
```

#### Download Document

```http
GET /api/documents/:id/download
```

#### Auto-generate for Student

```http
POST /api/documents/auto-generate/:studentId
```

### Compliance & Management

#### Get Expiring Documents

```http
GET /api/documents/expiring?days_ahead=30
```

#### GDPR Data Export

```http
GET /api/documents/export/:studentId
```

## Template System

### Template Variables

Templates use Handlebars-style variable substitution:

```html
<h1>Ausbildungsvertrag</h1>
<p>Student: {{student.first_name}} {{student.last_name}}</p>
<p>Branch: {{branch.name}}</p>
<p>Date: {{document.generated_date}}</p>
<p>License Class: {{contract.license_class}}</p>
<p>Basic Fee: {{pricing.basic_fee}} EUR</p>
```

### Available Variables

#### Student Data

- `{{student.first_name}}`
- `{{student.last_name}}`
- `{{student.email}}`
- `{{student.telephone}}`
- `{{student.address}}`
- `{{student.city}}`
- `{{student.postcode}}`
- `{{student.birthday}}`
- `{{student.registration_date}}`

#### Branch Data

- `{{branch.name}}`
- `{{branch.address}}`
- `{{branch.city}}`
- `{{branch.postcode}}`
- `{{branch.country}}`

#### Document Data

- `{{document.generated_date}}`
- `{{document.generated_time}}`
- `{{document.id}}`

#### Custom Variables

Templates can define custom variables through the `template_variables` JSON field.

### HTML Styling

Templates should include CSS for proper PDF formatting:

```html
<style>
  @page {
    margin: 2cm;
    size: A4;
  }

  body {
    font-family: Arial, sans-serif;
    font-size: 12px;
    line-height: 1.4;
  }

  .header {
    text-align: center;
    border-bottom: 2px solid #333;
    margin-bottom: 20px;
  }
</style>
```

## Security & Compliance

### GDPR Compliance

1. **Data Minimization**: Only collect necessary data
2. **Consent Tracking**: Record when and how consent was given
3. **Retention Periods**: Automatic deletion after legal periods
4. **Data Export**: Complete data export for individuals
5. **Audit Trail**: Every action is logged

### German Law Compliance

1. **Document Types**: All required German driving school documents
2. **Legal Basis**: Each template references applicable laws
3. **Retention Periods**: Follow German legal requirements
4. **Signatures**: Digital signature support for legal validity

### Security Features

1. **Private S3 Storage**: Documents stored in encrypted private buckets
2. **Signed URLs**: Temporary access URLs with expiration
3. **Access Control**: Role-based document access
4. **Audit Logging**: Complete access and modification history
5. **Data Encryption**: Encryption at rest and in transit

## Installation & Setup

### 1. Dependencies

```bash
npm install puppeteer aws-sdk uuid multer express-validator
npm install --save-dev @types/multer @types/uuid
```

### 2. Environment Variables

```env
# AWS Configuration
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=eu-central-1
AWS_PRIVATE_BUCKET=your-private-bucket
AWS_PUBLIC_BUCKET=your-public-bucket

# Database
REMOTE_DATABASE_URL=your_postgres_url
```

### 3. Database Migration

```bash
npx prisma migrate dev --name 'add_document_system'
npx prisma generate
```

### 4. Seed Templates

```bash
npm run seed:documents
```

### 5. Configure Routes

```typescript
// In your main app.ts
import documentRoutes from "./src/routes/document-routes.js";

app.use("/api/documents", documentRoutes);
```

## Usage Examples

### Creating a Custom Template

```typescript
import { documentService } from "./src/services/document-service.js";

const template = await documentService.createDocumentTemplate({
  name: "Custom Contract",
  description: "Customized training contract",
  document_type: "AUSBILDUNGSVERTRAG",
  template_content: htmlContent,
  version: "1.0",
  is_required: true,
  auto_generate: false,
  requires_signature: true,
  created_by: "admin_account_id",
});
```

### Generating a Document

```typescript
const document = await documentService.generateStudentDocument({
  student_id: "student_123",
  template_id: "template_uuid",
  variables_data: {
    contract: { license_class: "B" },
    pricing: { basic_fee: 450.0 },
  },
  created_by: "instructor_account_id",
});
```

### Auto-generating for New Student

```typescript
// This should be called when a new student registers
const documents = await documentService.autoGenerateDocumentsForStudent(
  "new_student_id",
  "admin_account_id"
);
```

## Troubleshooting

### Common Issues

#### 1. Template Not Found

```text
Error: Document template not found
```

**Solution**: Ensure the template ID exists and is not deleted.

#### 2. PDF Generation Fails

```text
Error: Failed to generate PDF
```

**Solutions**:

- Check Puppeteer installation
- Verify HTML template syntax
- Check server memory limits

#### 3. S3 Upload Fails

```text
Error: Failed to upload file to S3
```

**Solutions**:

- Verify AWS credentials
- Check bucket permissions
- Ensure bucket exists

#### 4. Variable Substitution Issues

```text
Variables not replaced in template
```

**Solutions**:

- Check variable syntax: `{{variable.name}}`
- Verify variable data is provided
- Check template_variables JSON structure

### Debug Mode

Enable debug logging:

```typescript
import { logger } from "./src/utils/logger.js";

logger.debug("Document generation started", {
  student_id: "student_123",
  template_id: "template_uuid",
});
```

### Performance Optimization

1. **PDF Generation**: Use headless Chrome in production
2. **S3 Uploads**: Implement connection pooling
3. **Database Queries**: Use proper indexing
4. **Caching**: Cache frequently used templates

## Legal Considerations

### German Driving School Requirements

1. **Document Retention**: Follow legal retention periods
2. **Data Protection**: Comply with GDPR requirements
3. **Digital Signatures**: Ensure legal validity
4. **Audit Trail**: Maintain complete documentation

### Compliance Checklist

- [ ] All required document types implemented
- [ ] Proper retention periods configured
- [ ] GDPR consent mechanisms in place
- [ ] Audit logging enabled
- [ ] Secure storage configured
- [ ] Digital signature support
- [ ] Data export functionality
- [ ] Regular compliance reviews

---

For technical support or questions about the document management system, please refer to the development team or create an issue in the project repository.
