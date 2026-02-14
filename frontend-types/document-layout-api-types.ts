/**
 * Document Layout Configuration API Types
 *
 * This file contains all TypeScript interfaces and types that the frontend
 * should expect when consuming the Document Layout Configuration API endpoints.
 *
 * Base URL: /api/documents/layout-config
 *
 * Last Updated: October 18, 2025
 * Backend Version: Single Global Configuration (Simplified)
 */

// ===============================================
// ENUMS - Must match backend database enums
// ===============================================

export enum LogoType {
  SQUARE = "SQUARE", // 1:1 ratio - ideal for logos, icons
  HORIZONTAL = "HORIZONTAL", // Landscape - wider than tall
  VERTICAL = "VERTICAL", // Portrait - taller than wide
}

export enum LogoPosition {
  TOP_LEFT = "TOP_LEFT",
  TOP_CENTER = "TOP_CENTER",
  TOP_RIGHT = "TOP_RIGHT",
  HEADER_LEFT = "HEADER_LEFT", // Within header template
  HEADER_CENTER = "HEADER_CENTER", // Within header template
  HEADER_RIGHT = "HEADER_RIGHT", // Within header template
}

// ===============================================
// TRANSLATION INTERFACES
// ===============================================

/**
 * Translation interfaces for UI display
 */
export interface DocumentLayoutTranslations {
  language: string;

  // Display labels for enum values (NOT the enum values themselves)
  logo_types_display: {
    SQUARE: string;
    HORIZONTAL: string;
    VERTICAL: string;
  };

  logo_positions_display: {
    TOP_LEFT: string;
    TOP_CENTER: string;
    TOP_RIGHT: string;
    HEADER_LEFT: string;
    HEADER_CENTER: string;
    HEADER_RIGHT: string;
  };

  // UI Labels and descriptions
  labels: {
    title: string;
    description: string;
    logo_title: string;
    logo_upload: string;
    logo_position: string;
    logo_type: string;
    logo_constraints: string;
    templates_title: string;
    header_template: string;
    footer_template: string;
    syntax_help: string;
    margins_title: string;
    margins_description: string;
    top_margin: string;
    right_margin: string;
    bottom_margin: string;
    left_margin: string;
    margin_unit: string;
    margin_conversion: string;
  };

  // Action buttons
  actions: {
    create: string;
    update: string;
    delete: string;
    preview: string;
    reset_to_defaults: string;
  };

  // Status options
  status: {
    active: string;
    inactive: string;
    make_active: string;
  };

  // Success messages
  messages: {
    created_successfully: string;
    updated_successfully: string;
    deleted_successfully: string;
    activated_successfully: string;
    logo_uploaded_successfully: string;
    no_active_configuration: string;
    configuration_not_found: string;
  };

  // Validation messages
  validation: {
    logo_position_invalid: string;
    margins_invalid: string;
    file_too_large: string;
    invalid_file_type: string;
    template_syntax_error: string;
  };

  // Business rules explanations
  business_rules: {
    authentication_required: string;
    manage_permission_required: string;
    read_permission_required: string;
  };

  // Template variables help
  template_variables: {
    title: string;
    branch_variables: string;
    document_variables: string;
  };
}

// ===============================================
// BASE INTERFACES
// ===============================================

/**
 * Page margins configuration in points (72 points = 1 inch)
 */
export interface PageMargins {
  top: number; // Range: 0-500 points
  right: number; // Range: 0-500 points
  bottom: number; // Range: 0-500 points
  left: number; // Range: 0-500 points
}

/**
 * File information for uploaded logos
 */
export interface LogoFile {
  id: string;
  bucket: string;
  file_name: string;
  original_name: string;
  size: number;
  type: string;
  url: string;
  created_at: string;
  updated_at: string | null;
}

/**
 * Branch information (minimal subset)
 */
export interface BranchInfo {
  id: string;
  name: string;
  email?: string;
  phone?: string;
}

// ===============================================
// MAIN DOCUMENT LAYOUT CONFIGURATION
// ===============================================

/**
 * Global Document Layout Configuration object
 * This is what you'll receive from GET requests
 */
export interface DocumentLayoutConfiguration {
  id: string;
  logo_file_id: string | null;
  logo_type: LogoType | null;
  logo_position: LogoPosition;
  page_margins: PageMargins;
  created_at: string;
  updated_at: string | null;

  // Relations (when included)
  logo_file?: LogoFile | null;
}

// ===============================================
// REQUEST PAYLOADS
// ===============================================

/**
 * Data required to create a new global layout configuration
 * Used for POST /api/documents/layout-config
 */
export interface CreateLayoutConfigRequest {
  logo_position?: LogoPosition;
  page_margins?: PageMargins;
  // Logo file should be sent as multipart/form-data with key 'logo'
}

/**
 * Data for updating the global layout configuration
 * Used for PATCH /api/documents/layout-config
 */
export interface UpdateLayoutConfigRequest {
  logo_position?: LogoPosition;
  page_margins?: PageMargins;
  // Logo file should be sent as multipart/form-data with key 'logo'
}

// ===============================================
// API RESPONSE WRAPPERS
// ===============================================

/**
 * Standard API success response wrapper
 */
export interface ApiSuccessResponse<T = any> {
  success: true;
  message: string;
  data: T;
}

/**
 * Standard API error response wrapper
 */
export interface ApiErrorResponse {
  success: false;
  message: string;
  error?: string;
  details?: any;
}

/**
 * All API responses follow this pattern
 */
export type ApiResponse<T = any> = ApiSuccessResponse<T> | ApiErrorResponse;

// ===============================================
// ENDPOINT-SPECIFIC RESPONSE TYPES
// ===============================================

/**
 * GET /api/documents/layout-configs/defaults
 * Returns default configuration values and all available options
 */
export interface DefaultLayoutConfigResponse {
  // Default values
  default_page_margins: PageMargins;
  default_logo_position: LogoPosition;

  // All available options (enum values - keep as server values)
  logo_types: LogoType[];
  logo_positions: LogoPosition[];

  // File upload constraints
  max_logo_file_size: number; // In bytes (2MB = 2097152)
  allowed_image_types: string[]; // ["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"]
  logo_form_field_name: string; // "logo" - use this as the key when uploading files

  // Validation constraints
  margin_constraints: {
    min_value: number; // 0
    max_value: number; // 500
    unit: string; // "points"
    conversion_note: string; // "72 points = 1 inch"
  };

  // Template information
  template_syntax: string; // "handlebars"
  available_template_variables: {
    branch: string[]; // ["name", "email", "phone", "address", "city", "postcode", "country"]
    document: string[]; // ["type", "generated_at", "expires_at"]
  };

  // Business rules
  business_rules: {
    requires_authentication: boolean; // true
    required_permissions: {
      read: string[]; // ["READ_DOCUMENT_TEMPLATE"]
      create: string[]; // ["CREATE_DOCUMENT_TEMPLATE"]
      update: string[]; // ["UPDATE_DOCUMENT_TEMPLATE"]
      delete: string[]; // ["DELETE_DOCUMENT_TEMPLATE"]
    };
  };

  // Translations for UI display (user's language)
  translations: DocumentLayoutTranslations;
}

/**
 * POST /api/documents/layout-config
 * Returns created configuration
 */
export type CreateLayoutConfigResponse = ApiResponse<DocumentLayoutConfiguration>;

/**
 * PATCH /api/documents/layout-config
 * Returns updated configuration
 */
export type UpdateLayoutConfigResponse = ApiResponse<DocumentLayoutConfiguration>;

/**
 * GET /api/documents/layout-config
 * Returns the global configuration (or null if none exists)
 */
export type GetLayoutConfigResponse = ApiResponse<DocumentLayoutConfiguration | null>;

/**
 * DELETE /api/documents/layout-config
 * Returns success confirmation
 */
export interface DeleteLayoutConfigResponse {
  success: true;
  message: string;
  data: {
    deleted_id: string;
  };
}

// ===============================================
// FILE UPLOAD CONSTRAINTS
// ===============================================

/**
 * Logo file upload constraints (matches backend exactly)
 */
export const LOGO_UPLOAD_CONSTRAINTS = {
  MAX_FILE_SIZE: 2 * 1024 * 1024, // 2MB in bytes
  ALLOWED_TYPES: ["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"] as const,
  FORM_FIELD_NAME: "logo", // Use this as the key when uploading files
} as const;

/**
 * Margin validation constraints (matches backend exactly)
 */
export const MARGIN_CONSTRAINTS = {
  MIN_VALUE: 0,
  MAX_VALUE: 500,
  UNIT: "points",
  POINTS_PER_INCH: 72,
} as const;

/**
 * Default page margins (in points, where 72 points = 1 inch)
 */
export const DEFAULT_PAGE_MARGINS: PageMargins = {
  top: 72,
  right: 72,
  bottom: 72,
  left: 72,
} as const;

// ===============================================
// VALIDATION HELPERS
// ===============================================

/**
 * Helper type guards for runtime validation
 */
export const ValidationHelpers = {
  isValidUUID: (uuid: string): boolean => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  },

  isValidLogoPosition: (position: string): position is LogoPosition => {
    return Object.values(LogoPosition).includes(position as LogoPosition);
  },

  isValidLogoType: (type: string): type is LogoType => {
    return Object.values(LogoType).includes(type as LogoType);
  },

  isValidMargin: (value: number): boolean => {
    return (
      !isNaN(value) &&
      value >= MARGIN_CONSTRAINTS.MIN_VALUE &&
      value <= MARGIN_CONSTRAINTS.MAX_VALUE
    );
  },

  isValidPageMargins: (margins: any): margins is PageMargins => {
    return (
      typeof margins === "object" &&
      margins !== null &&
      ValidationHelpers.isValidMargin(margins.top) &&
      ValidationHelpers.isValidMargin(margins.right) &&
      ValidationHelpers.isValidMargin(margins.bottom) &&
      ValidationHelpers.isValidMargin(margins.left)
    );
  },
} as const;

// ===============================================
// USAGE EXAMPLES AND DOCUMENTATION
// ===============================================

/**
 * USAGE EXAMPLES:
 *
 * 1. Get all configuration options:
 *    GET /api/documents/layout-configs/defaults
 *    Headers: { Accept-Language: 'de' } // Optional: Request German translations
 *    Response: ApiResponse<DefaultLayoutConfigResponse>
 *
 * 2. Create global layout configuration:
 *    POST /api/documents/layout-config
 *    Content-Type: multipart/form-data
 *    Body: {
 *      logo_position: "TOP_LEFT",
 *      page_margins: { top: 72, right: 72, bottom: 72, left: 72 },
 *      logo: File // Upload file with key 'logo'
 *    }
 *    Response: CreateLayoutConfigResponse
 *
 * 3. Get the global configuration:
 *    GET /api/documents/layout-config
 *    Response: GetLayoutConfigResponse
 *
 * 4. Update the global configuration:
 *    PATCH /api/documents/layout-config
 *    Content-Type: multipart/form-data
 *    Body: {
 *      logo_position: "TOP_CENTER",
 *      logo: File // Optional: new logo file
 *    }
 *    Response: UpdateLayoutConfigResponse
 *
 * 5. Delete the global configuration:
 *    DELETE /api/documents/layout-config
 *    Response: DeleteLayoutConfigResponse
 */

/**
 * IMPORTANT NOTES FOR FRONTEND DEVELOPERS:
 *
 * 1. SINGLE GLOBAL CONFIGURATION:
 *    - There is only ONE document layout configuration for the entire system
 *    - No branch-specific configurations
 *    - Create once, update as needed
 *
 * 2. ULTRA-SIMPLIFIED DESIGN APPROACH:
 *    - Header: Contains only the logo (positioned as specified)
 *    - Footer: Completely handled by backend (no customization needed)
 *    - Backend handles ALL HTML generation, styling, and content
 *    - Frontend only needs to manage logo upload and positioning
 *
 * 3. MINIMAL CONFIGURATION:
 *    - Only logo file, logo position, and page margins are configurable
 *    - All document content and footer text is hardcoded in backend
 *    - Maximum simplicity for frontend implementation
 *
 * 4. AUTHENTICATION: All endpoints require authentication headers
 *    - Include JWT token in Authorization header
 *
 * 5. PERMISSIONS: Check user permissions before calling endpoints (Granular CRUD)
 *    - CREATE: Requires "CREATE_DOCUMENT_TEMPLATE" permission
 *    - READ: Requires "READ_DOCUMENT_TEMPLATE" permission
 *    - UPDATE: Requires "UPDATE_DOCUMENT_TEMPLATE" permission
 *    - DELETE: Requires "DELETE_DOCUMENT_TEMPLATE" permission
 *
 * 6. FILE UPLOADS: Use multipart/form-data with key 'logo'
 *    - Max file size: 2MB
 *    - Allowed types: JPEG, PNG, GIF, WebP
 *    - Backend automatically detects logo type (SQUARE/HORIZONTAL/VERTICAL)
 *
 * 7. ERROR HANDLING: Always check the 'success' field in API responses
 *    - success: true = operation completed successfully
 *    - success: false = error occurred, check 'message' and 'error' fields
 *
 * 7. VALIDATION: Use the provided ValidationHelpers
 *    - Page margins: 0-500 points (72 points = 1 inch)
 *    - Logo positions and types from enum values
 */
