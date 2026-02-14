import { getTranslationFunction } from "./translate.js";

/**
 * Get document layout translations for a specific language
 * @param language - Language code (e.g., 'en', 'de')
 * @returns Object containing all document layout translations
 */
export function getDocumentLayoutTranslations(language: string = "en") {
  try {
    const t = getTranslationFunction(language);

    return {
      // Logo types with display names (keeping enum values separate)
      logo_types_display: {
        SQUARE: t("document-layout:document_layout.logo_types.SQUARE"),
        HORIZONTAL: t("document-layout:document_layout.logo_types.HORIZONTAL"),
        VERTICAL: t("document-layout:document_layout.logo_types.VERTICAL"),
      },

      // Logo positions with display names (keeping enum values separate)
      logo_positions_display: {
        TOP_LEFT: t("document-layout:document_layout.logo_positions.TOP_LEFT"),
        TOP_CENTER: t("document-layout:document_layout.logo_positions.TOP_CENTER"),
        TOP_RIGHT: t("document-layout:document_layout.logo_positions.TOP_RIGHT"),
        HEADER_LEFT: t("document-layout:document_layout.logo_positions.HEADER_LEFT"),
        HEADER_CENTER: t("document-layout:document_layout.logo_positions.HEADER_CENTER"),
        HEADER_RIGHT: t("document-layout:document_layout.logo_positions.HEADER_RIGHT"),
      },

      // UI Labels and descriptions
      labels: {
        title: t("document-layout:document_layout.title"),
        description: t("document-layout:document_layout.description"),
        logo_title: t("document-layout:document_layout.logo.title"),
        logo_upload: t("document-layout:document_layout.logo.upload"),
        logo_position: t("document-layout:document_layout.logo.position"),
        logo_type: t("document-layout:document_layout.logo.type"),
        logo_constraints: t("document-layout:document_layout.logo.constraints"),
        margins_title: t("document-layout:document_layout.margins.title"),
        margins_description: t("document-layout:document_layout.margins.description"),
        top_margin: t("document-layout:document_layout.margins.top"),
        right_margin: t("document-layout:document_layout.margins.right"),
        bottom_margin: t("document-layout:document_layout.margins.bottom"),
        left_margin: t("document-layout:document_layout.margins.left"),
        margin_unit: t("document-layout:document_layout.margins.unit"),
        margin_conversion: t("document-layout:document_layout.margins.conversion"),
      },

      // Action buttons
      actions: {
        create: t("document-layout:document_layout.actions.create"),
        update: t("document-layout:document_layout.actions.update"),
        delete: t("document-layout:document_layout.actions.delete"),
        preview: t("document-layout:document_layout.actions.preview"),
        reset_to_defaults: t("document-layout:document_layout.actions.reset_to_defaults"),
      },

      // Status options
      status: {
        active: t("document-layout:document_layout.status.active"),
        inactive: t("document-layout:document_layout.status.inactive"),
        make_active: t("document-layout:document_layout.status.make_active"),
      },

      // Success messages
      messages: {
        created_successfully: t("document-layout:document_layout.messages.created_successfully"),
        updated_successfully: t("document-layout:document_layout.messages.updated_successfully"),
        deleted_successfully: t("document-layout:document_layout.messages.deleted_successfully"),
        activated_successfully: t(
          "document-layout:document_layout.messages.activated_successfully"
        ),
        logo_uploaded_successfully: t(
          "document-layout:document_layout.messages.logo_uploaded_successfully"
        ),
        no_active_configuration: t(
          "document-layout:document_layout.messages.no_active_configuration"
        ),
        configuration_not_found: t(
          "document-layout:document_layout.messages.configuration_not_found"
        ),
      },

      // Validation messages
      validation: {
        branch_required: t("document-layout:document_layout.validation.branch_required"),
        logo_position_invalid: t(
          "document-layout:document_layout.validation.logo_position_invalid"
        ),
        margins_invalid: t("document-layout:document_layout.validation.margins_invalid"),
        file_too_large: t("document-layout:document_layout.validation.file_too_large"),
        invalid_file_type: t("document-layout:document_layout.validation.invalid_file_type"),
      },

      // Business rules explanations
      business_rules: {
        authentication_required: t(
          "document-layout:document_layout.business_rules.authentication_required"
        ),
        manage_permission_required: t(
          "document-layout:document_layout.business_rules.manage_permission_required"
        ),
        read_permission_required: t(
          "document-layout:document_layout.business_rules.read_permission_required"
        ),
      },
    };
  } catch {
    // Fallback to English if translation fails
    console.warn(
      `Failed to load document layout translations for language: ${language}. Falling back to English.`
    );

    if (language !== "en") {
      return getDocumentLayoutTranslations("en");
    }

    // Ultimate fallback - hardcoded English
    return getFallbackTranslations();
  }
}

/**
 * Fallback translations in case i18n system fails
 */
function getFallbackTranslations() {
  return {
    logo_types_display: {
      SQUARE: "Square (1:1 ratio)",
      HORIZONTAL: "Horizontal (landscape)",
      VERTICAL: "Vertical (portrait)",
    },
    logo_positions_display: {
      TOP_LEFT: "Top Left",
      TOP_CENTER: "Top Center",
      TOP_RIGHT: "Top Right",
      HEADER_LEFT: "Header Left",
      HEADER_CENTER: "Header Center",
      HEADER_RIGHT: "Header Right",
    },
    labels: {
      title: "Document Layout Configuration",
      description: "Configure how documents look for your branch",
      logo_title: "Logo Settings",
      logo_upload: "Upload Logo",
      logo_position: "Logo Position",
      logo_type: "Logo Type",
      logo_constraints: "Logo must be JPEG, PNG, GIF, or WebP, maximum 2MB",
      templates_title: "Templates",
      header_template: "Header Template",
      footer_template: "Footer Template",
      syntax_help: "Use Handlebars syntax for variables",
      margins_title: "Page Margins",
      margins_description: "Set margins in points (72 points = 1 inch)",
      top_margin: "Top Margin",
      right_margin: "Right Margin",
      bottom_margin: "Bottom Margin",
      left_margin: "Left Margin",
      margin_unit: "points",
      margin_conversion: "72 points = 1 inch",
    },
    actions: {
      create: "Create Layout Configuration",
      update: "Update Configuration",
      delete: "Delete Configuration",
      preview: "Preview",
      reset_to_defaults: "Reset to Defaults",
    },
    status: {
      active: "Active",
      inactive: "Inactive",
      make_active: "Make Active",
    },
    messages: {
      created_successfully: "Document layout configuration created successfully",
      updated_successfully: "Document layout configuration updated successfully",
      deleted_successfully: "Document layout configuration deleted successfully",
      activated_successfully: "Configuration activated successfully",
      logo_uploaded_successfully: "Logo uploaded successfully",
      no_active_configuration: "No active configuration found for this branch",
      configuration_not_found: "Configuration not found",
    },
    validation: {
      logo_position_invalid: "Invalid logo position",
      margins_invalid: "Margins must be between 0 and 500 points",
      file_too_large: "File size must be less than 2MB",
      invalid_file_type: "Only JPEG, PNG, GIF, and WebP files are allowed",
    },
    business_rules: {
      authentication_required: "Authentication required for all operations",
      create_permission_required: "CREATE_DOCUMENT_TEMPLATE permission required for creating",
      update_permission_required: "UPDATE_DOCUMENT_TEMPLATE permission required for updating",
      delete_permission_required: "DELETE_DOCUMENT_TEMPLATE permission required for deleting",
      read_permission_required: "READ_DOCUMENT_TEMPLATE permission required for viewing",
    },
  };
}

export default getDocumentLayoutTranslations;
