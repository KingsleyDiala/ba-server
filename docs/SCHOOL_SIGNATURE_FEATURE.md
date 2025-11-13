# School Signature Upload Feature

## Overview

This feature allows uploading a school signature image to the document layout configuration. The signature can be used for `drivingSchool` type placeholders in generated documents.

## Database Changes

### Schema Updates

A new field has been added to the `DocumentLayoutConfiguration` model:

```prisma
model DocumentLayoutConfiguration {
  // ... existing fields
  signature_file_id  String?  @db.Uuid
  signature_file     File?    @relation("document_layout_signatures", fields: [signature_file_id], references: [id])
}
```

The `File` model now has a corresponding relation:

```prisma
model File {
  // ... existing relations
  document_layout_signatures DocumentLayoutConfiguration[] @relation("document_layout_signatures")
}
```

### Migration

- **Migration name**: `20251113112151_add_signature_to_document_layout`
- **Status**: Applied successfully ✅

## API Changes

### PATCH `/api/admin/document-layout-config`

Updates the document layout configuration with optional school signature.

#### Request

- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `logo_position` (optional): Logo position enum
  - `page_margins` (optional): JSON string for margins
  - `logo` (optional): Logo image file
  - **`signature` (new, optional)**: School signature image file (PNG only, max 1MB)
  - **`remove_signature` (new, optional)**: Set to `"true"` to remove existing signature

#### Signature File Constraints

- **Format**: PNG only (for transparency support)
- **Max Size**: 1MB (1,048,576 bytes)
- **Field Name**: `signature`

#### Response

```json
{
  "success": true,
  "message": "Document layout configuration updated successfully",
  "data": {
    "id": "uuid",
    "logo_position": "TOP_LEFT",
    "page_margins": { "top": 72, "right": 72, "bottom": 72, "left": 72 },
    "signature_file_id": "uuid",
    "signature_file": {
      "id": "uuid",
      "filename": "school_signature_1699564123456.png",
      "url": "https://presigned-url...",
      "mimetype": "image/png",
      "size": 123456
      // ... other file fields
    }
    // ... other config fields
  }
}
```

### GET `/api/admin/document-layout-config`

Retrieves the current document layout configuration.

#### GET Response

Now includes `signature_file` object with presigned URL (2-hour expiry) if a signature is uploaded:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "signature_file_id": "uuid",
    "signature_file": {
      "id": "uuid",
      "filename": "school_signature_1699564123456.png",
      "url": "https://presigned-url...", // 2-hour expiry
      "mimetype": "image/png",
      "size": 123456
    }
    // ... other config fields
  }
}
```

### GET `/api/documents/layout-configs/defaults`

Returns default values and constraints for the layout configuration.

#### Defaults Response Fields

```json
{
  "success": true,
  "data": {
    // ... existing fields
    "max_signature_file_size": 1048576, // 1MB in bytes
    "signature_allowed_types": ["image/png"],
    "signature_form_field_name": "signature"
  }
}
```

## Service Layer

### New Functions

#### `validateSignatureFile(file: SignatureUploadData): void`

Validates signature file constraints:

- Non-empty buffer
- PNG mimetype only (`image/png`)
- Size ≤ 1MB

**Throws**:

- `BadRequestError` if validation fails

#### `uploadSignatureService(file: SignatureUploadData): Promise<FileRecord>`

Uploads signature file to S3 and creates database record:

- Validates file using `validateSignatureFile()`
- Generates filename: `school_signature_{timestamp}.png`
- Uploads to S3 private bucket
- Returns file record with metadata

### Updated Functions

#### `updateDocumentLayoutConfigService({ data, logoFile, signatureFile, removeSignature })`

Now accepts optional signature-related parameters:

- `signatureFile`: Uploads new signature if provided
- `removeSignature`: Set to `true` to remove existing signature
- Automatically replaces old signature when uploading new one
- Deletes signature from both S3 and database when removing
- Updates `signature_file_id` in database (sets to `null` when removing)
- Returns config with `signature_file` relation

**Signature Removal Logic**:

1. When `removeSignature: true`, deletes file from S3 using AWS SDK
2. Removes file record from database
3. Sets `signature_file_id` to `null` in configuration
4. Previous signature is no longer accessible

**Signature Replacement Logic**:

1. When uploading new signature, automatically removes old one first
2. Prevents orphaned files in S3
3. Maintains single signature per configuration

#### `getDocumentLayoutConfigService()`

Now includes `signature_file` in query:

- Generates presigned URL for signature (2-hour expiry)
- Returns signature file metadata with URL
- Returns `null` for `signature_file_id` if no signature exists

## File Naming Convention

Signature files are named with the pattern:

```text
school_signature_{timestamp}.png
```

Example: `school_signature_1699564123456.png`

## Storage

- **Location**: AWS S3 private bucket
- **Path**: Same bucket as other files (determined by `uploadFileService`)
- **Access**: Presigned URLs with 2-hour expiry for document generation

## Frontend Integration

### Uploading a Signature

```typescript
const formData = new FormData();
formData.append("signature", signatureFile); // PNG file only

const response = await fetch("/api/admin/document-layout-config", {
  method: "PATCH",
  body: formData,
  credentials: "include",
});

const { data } = await response.json();
console.log(data.signature_file); // File metadata with presigned URL
```

### Removing a Signature

```typescript
const formData = new FormData();
formData.append("remove_signature", "true");

const response = await fetch("/api/admin/document-layout-config", {
  method: "PATCH",
  body: formData,
  credentials: "include",
});

const { data } = await response.json();
console.log(data.signature_file); // Will be null
console.log(data.signature_file_id); // Will be null
// Previous signature file has been deleted from both S3 and database
```

### Retrieving Current Signature

```typescript
const response = await fetch("/api/admin/document-layout-config", {
  credentials: "include",
});

const { data } = await response.json();
if (data.signature_file) {
  // Display signature using presigned URL
  const signatureUrl = data.signature_file.url;
  const signatureSize = data.signature_file.size;
} else {
  // No signature uploaded or signature was removed
  console.log("No signature available");
}
```

## Integration with PDF Signature Embedding

The school signature works together with the existing PDF signature embedding feature:

### Signature Types in Documents

1. **Student Signature** (`type: "student"`):
   - Uploaded by students during document signing
   - Stored in `StudentDocument.signature_file`
   - Used for placeholders with `type: "student"`

2. **School Signature** (`type: "drivingSchool"`):
   - Uploaded via document layout configuration (this feature)
   - Stored in `DocumentLayoutConfiguration.signature_file`
   - Used for placeholders with `type: "drivingSchool"`

### TipTap Signature Placeholder

```json
{
  "type": "signaturePlaceholder",
  "attrs": {
    "type": "drivingSchool", // Use school signature
    "width": 200,
    "height": 60,
    "label": "Driving School Signature"
  }
}
```

### PDF Embedding Flow

1. Document is generated with signature placeholders
2. `pdf-signature-service.ts` detects placeholders in TipTap JSON
3. School signature is fetched from `DocumentLayoutConfiguration.signature_file`
4. Signature is embedded at placeholder location in PDF
5. Modified PDF is uploaded back to S3

## Error Handling

### Validation Errors

- **Invalid file type**: Returns 400 with message "Invalid signature file type. Only PNG images are allowed"
- **File too large**: Returns 400 with message "Signature file size exceeds maximum allowed size of 1MB"
- **Empty file**: Returns 400 with message "Signature file data is empty"

### Upload/Removal Errors

- S3 upload failures are propagated with original error context
- S3 deletion failures are logged but don't stop database cleanup (fail-safe approach)
- Database transaction failures are rolled back automatically
- Transaction timeout set to 30 seconds to accommodate S3 operations

### Important Notes

- When removing a signature, S3 deletion is attempted first
- If S3 deletion fails, the database record is still removed (logged as warning)
- This prevents orphaned database records even if S3 cleanup fails
- Old signatures are automatically deleted when uploading new ones to prevent S3 clutter

## Testing Checklist

### Manual Testing

- [ ] Upload PNG signature successfully
- [ ] Verify signature stored in S3
- [ ] Verify `signature_file_id` updated in database
- [ ] GET endpoint returns signature with presigned URL
- [ ] Presigned URL is valid and accessible
- [ ] Replace existing signature with new one
- [ ] Verify old signature deleted from S3 when replacing
- [ ] **Remove signature using `remove_signature: true`**
- [ ] **Verify signature deleted from S3 after removal**
- [ ] **Verify signature deleted from database after removal**
- [ ] **Verify `signature_file_id` is null after removal**
- [ ] **GET endpoint returns null for signature after removal**
- [ ] Upload non-PNG file returns error
- [ ] Upload file > 1MB returns error
- [ ] Defaults endpoint includes signature constraints

### Integration Testing

- [ ] School signature used in `drivingSchool` type placeholders
- [ ] PDF embedding works with school signature
- [ ] School signature and student signature both work in same document
- [ ] **Documents render correctly when signature is removed**

## Security Considerations

1. **File Type Restriction**: Only PNG files allowed to prevent malicious file uploads
2. **Size Limit**: 1MB maximum to prevent storage abuse
3. **Access Control**: Endpoint requires admin authentication (configure as needed)
4. **Presigned URLs**: Time-limited access (2 hours) prevents unauthorized long-term access
5. **Private S3 Bucket**: Files not publicly accessible

## Future Enhancements

Potential improvements:

- Allow multiple school signatures (per branch)
- Signature version history
- Signature expiration dates
- Signature approval workflow
- Image optimization/compression
- Support for SVG format (scalable signatures)

## Related Documentation

- [SIGNATURE_EMBEDDING_IMPLEMENTATION.md](./SIGNATURE_EMBEDDING_IMPLEMENTATION.md) - PDF signature embedding technical details
- [SIGNATURE_PLACEHOLDER_GUIDE.md](./SIGNATURE_PLACEHOLDER_GUIDE.md) - Frontend TipTap implementation guide
- [DOCUMENT_MANAGEMENT_SYSTEM.md](./DOCUMENT_MANAGEMENT_SYSTEM.md) - Overall document system architecture
