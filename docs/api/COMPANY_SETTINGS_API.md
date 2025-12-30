# Company Settings API

API documentation for managing company-wide settings including basic information, branding, legal details, and banking information.

## Overview

The Company Settings API provides endpoints for managing a singleton company settings record. This feature supports:

- Basic company information (name, contact details)
- Address information
- Legal information (tax ID, VAT, registration)
- Social media links
- Branding (logo, favicon, colors)
- Banking information (for invoices)

## Authentication

All endpoints require authentication via JWT Bearer token.

| Endpoint | Required Role |
|----------|---------------|
| GET `/company-settings` | Any authenticated user |
| PUT `/company-settings` | Admin, Owner |
| POST `/company-settings/logo` | Admin, Owner |
| DELETE `/company-settings/logo` | Admin, Owner |
| POST `/company-settings/favicon` | Admin, Owner |
| DELETE `/company-settings/favicon` | Admin, Owner |

## Base URL

```
/api/v1/fahrschule/company-settings
```

---

## Endpoints

### Get Company Settings

Retrieves the current company settings. Creates a default record if none exists (singleton pattern).

```http
GET /api/v1/fahrschule/company-settings
```

#### Response

```json
{
  "id": "uuid",
  "company_name": "BA-Bildungsakademie GmbH",
  "company_email": "service@example.de",
  "company_website": "https://www.example.de",
  "company_phone_1": "+49 123 456789",
  "company_phone_2": null,
  "address": "Mittelhäuser Str. 70",
  "city": "Erfurt",
  "postcode": "99860",
  "country": "Germany",
  "tax_id": "12/345/67890",
  "vat_number": "DE123456789",
  "registration_number": "HRB 12345",
  "registration_court": "Amtsgericht Erfurt",
  "managing_directors": "Max Mustermann, Erika Musterfrau",
  "facebook_url": "https://facebook.com/example",
  "instagram_url": null,
  "twitter_url": null,
  "linkedin_url": null,
  "youtube_url": null,
  "tiktok_url": null,
  "logo_file_id": "uuid",
  "favicon_file_id": null,
  "primary_color": "#003D82",
  "secondary_color": "#00A8CC",
  "bank_name": "Sparkasse Erfurt",
  "bank_iban": "DE89370400440532013000",
  "bank_bic": "COBADEFFXXX",
  "bank_account_holder": "BA-Bildungsakademie GmbH",
  "logo_file": {
    "id": "uuid",
    "url": "https://s3.amazonaws.com/bucket/logo.png"
  },
  "favicon_file": null,
  "created_at": "2024-01-01T00:00:00.000Z",
  "updated_at": "2024-12-30T00:00:00.000Z"
}
```

---

### Update Company Settings

Updates company settings. All fields are optional.

```http
PUT /api/v1/fahrschule/company-settings
```

#### Request Body

```json
{
  "company_name": "New Company Name",
  "company_email": "new@example.de",
  "company_phone_1": "+49 123 456789",
  "primary_color": "#FF5733"
}
```

#### Field Constraints

| Field | Type | Max Length | Format |
|-------|------|------------|--------|
| company_name | string | 200 | Required |
| company_email | string | 100 | Email format |
| company_website | string | 200 | URL format |
| company_phone_1 | string | 30 | Phone format |
| company_phone_2 | string | 30 | Phone format |
| address | string | 200 | - |
| city | string | 100 | - |
| postcode | string | 20 | - |
| country | string | 100 | - |
| tax_id | string | 50 | - |
| vat_number | string | 50 | - |
| registration_number | string | 100 | - |
| registration_court | string | 200 | - |
| managing_directors | string | 500 | - |
| facebook_url | string | 300 | URL format |
| instagram_url | string | 300 | URL format |
| twitter_url | string | 300 | URL format |
| linkedin_url | string | 300 | URL format |
| youtube_url | string | 300 | URL format |
| tiktok_url | string | 300 | URL format |
| primary_color | string | 7 | Hex format (#RRGGBB) |
| secondary_color | string | 7 | Hex format (#RRGGBB) |
| bank_name | string | 100 | - |
| bank_iban | string | 34 | IBAN format |
| bank_bic | string | 11 | BIC/SWIFT format |
| bank_account_holder | string | 100 | - |

#### Response

```json
{
  "data": { /* CompanySettings object */ },
  "message": "Data saved successfully"
}
```

---

### Upload Logo

Uploads or replaces the company logo. Automatically deletes the previous logo if exists.

```http
POST /api/v1/fahrschule/company-settings/logo
Content-Type: multipart/form-data
```

#### Request

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| logo | File | Yes | Image file (PNG, JPEG, GIF, SVG, WebP) |

#### Constraints

- **Max file size**: 5 MB
- **Allowed MIME types**:
  - `image/png`
  - `image/jpeg`
  - `image/jpg`
  - `image/gif`
  - `image/svg+xml`
  - `image/webp`

#### Response

```json
{
  "data": { /* CompanySettings object with logo_file populated */ },
  "message": "File uploaded successfully"
}
```

#### Errors

| Status | Code | Description |
|--------|------|-------------|
| 400 | file_too_large | File exceeds 5 MB limit |
| 400 | invalid_file_type | File type not allowed |
| 400 | no_file_uploaded | No file provided |

---

### Delete Logo

Removes the company logo.

```http
DELETE /api/v1/fahrschule/company-settings/logo
```

#### Response

```json
{
  "data": { /* CompanySettings object with logo_file null */ },
  "message": "File deleted successfully"
}
```

---

### Upload Favicon

Uploads or replaces the company favicon.

```http
POST /api/v1/fahrschule/company-settings/favicon
Content-Type: multipart/form-data
```

#### Request

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| favicon | File | Yes | Image file |

#### Constraints

Same as logo upload:
- **Max file size**: 5 MB
- **Allowed MIME types**: PNG, JPEG, GIF, SVG, WebP

#### Response

```json
{
  "data": { /* CompanySettings object with favicon_file populated */ },
  "message": "File uploaded successfully"
}
```

---

### Delete Favicon

Removes the company favicon.

```http
DELETE /api/v1/fahrschule/company-settings/favicon
```

#### Response

```json
{
  "data": { /* CompanySettings object with favicon_file null */ },
  "message": "File deleted successfully"
}
```

---

## Database Schema

```prisma
model CompanySettings {
  id                   String    @id @default(uuid()) @db.VarChar(36)

  // Basic Info
  company_name         String    @db.VarChar(200)
  company_email        String?   @db.VarChar(100)
  company_website      String?   @db.VarChar(200)
  company_phone_1      String?   @db.VarChar(30)
  company_phone_2      String?   @db.VarChar(30)

  // Address
  address              String?   @db.VarChar(200)
  city                 String?   @db.VarChar(100)
  postcode             String?   @db.VarChar(20)
  country              String?   @db.VarChar(100)

  // Legal
  tax_id               String?   @db.VarChar(50)
  vat_number           String?   @db.VarChar(50)
  registration_number  String?   @db.VarChar(100)
  registration_court   String?   @db.VarChar(200)
  managing_directors   String?   @db.VarChar(500)

  // Social Media
  facebook_url         String?   @db.VarChar(300)
  instagram_url        String?   @db.VarChar(300)
  twitter_url          String?   @db.VarChar(300)
  linkedin_url         String?   @db.VarChar(300)
  youtube_url          String?   @db.VarChar(300)
  tiktok_url           String?   @db.VarChar(300)

  // Branding
  logo_file_id         String?
  favicon_file_id      String?
  primary_color        String?   @db.VarChar(7)
  secondary_color      String?   @db.VarChar(7)

  // Banking
  bank_name            String?   @db.VarChar(100)
  bank_iban            String?   @db.VarChar(34)
  bank_bic             String?   @db.VarChar(11)
  bank_account_holder  String?   @db.VarChar(100)

  // Timestamps
  created_at           DateTime  @default(now())
  updated_at           DateTime? @updatedAt

  // Relations
  logo_file            File?     @relation("CompanySettingsLogo", ...)
  favicon_file         File?     @relation("CompanySettingsFavicon", ...)

  @@map("company_settings")
}
```

---

## Service Layer

### Location

`src/services/db/fahrschule/companySettings.ts`

### Functions

| Function | Description |
|----------|-------------|
| `getCompanySettings()` | Returns singleton record, creates if not exists |
| `updateCompanySettings(data)` | Updates company settings |
| `updateLogoFile(fileId)` | Updates logo file reference |
| `updateFaviconFile(fileId)` | Updates favicon file reference |

---

## Controller Layer

### Location

`src/controllers/fahrschule/companySettingsController.ts`

### File Upload Validation

```typescript
// Maximum file size (5 MB)
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

// Allowed MIME types
const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/svg+xml",
  "image/webp",
];
```

---

## Error Handling

### Common Errors

| Error | Status | Message |
|-------|--------|---------|
| File too large | 400 | "File size too large" |
| Invalid file type | 400 | "Invalid file type" |
| No file uploaded | 400 | "No file uploaded" |
| Unauthorized | 401 | "Authentication required" |
| Forbidden | 403 | "Insufficient permissions" |

### Error Response Format

```json
{
  "success": false,
  "message": "File size too large",
  "statusCode": 400
}
```

---

## Translations

Error and success messages support i18n (German/English).

### Keys

**Success messages** (`src/locales/{lang}/success.json`):
- `general.data_saved`
- `file.file_uploaded`
- `file.file_deleted`

**Error messages** (`src/locales/{lang}/errors.json`):
- `file.file_too_large`
- `file.invalid_file_type`
- `file.no_file_uploaded`

---

## Usage Examples

### cURL Examples

**Get settings:**
```bash
curl -X GET \
  http://localhost:8000/api/v1/fahrschule/company-settings \
  -H "Authorization: Bearer <token>"
```

**Update settings:**
```bash
curl -X PUT \
  http://localhost:8000/api/v1/fahrschule/company-settings \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"company_name": "New Name", "primary_color": "#FF5733"}'
```

**Upload logo:**
```bash
curl -X POST \
  http://localhost:8000/api/v1/fahrschule/company-settings/logo \
  -H "Authorization: Bearer <token>" \
  -F "logo=@/path/to/logo.png"
```

**Delete logo:**
```bash
curl -X DELETE \
  http://localhost:8000/api/v1/fahrschule/company-settings/logo \
  -H "Authorization: Bearer <token>"
```

---

## Related Files

| File | Description |
|------|-------------|
| `src/controllers/fahrschule/companySettingsController.ts` | HTTP handlers |
| `src/services/db/fahrschule/companySettings.ts` | Business logic |
| `src/routes/fahrschule/companySettingsRoutes.ts` | Route definitions |
| `tests/unit/services/fahrschule/companySettings.test.ts` | Unit tests |
| `prisma/schema.prisma` | Database schema |
