import { Request } from "express";
import {
  translateSuccess,
  translateError,
  getLanguageFromRequest,
  SupportedLanguage,
  TranslationOptions,
  DEFAULT_LANGUAGE,
  PRIMARY_LANGUAGE,
} from "./translate.js";

/**
 * Response Translation Helper
 *
 * Provides pre-built translation message factories for HTTP response messages.
 * Used primarily in controllers to generate localized success and error messages.
 *
 * @example
 * ```typescript
 * const messages = createResponseMessages(getLanguageFromReq(req));
 * res.json({ message: messages.user.profileUpdated() });
 * ```
 */

// =============================================================================
// Types
// =============================================================================

/** Response translator with convenience methods */
export interface ResponseTranslator {
  /** Current language code */
  language: SupportedLanguage;
  /** Translate a success message */
  success: (key: string, options?: TranslationOptions) => string;
  /** Translate an error message */
  error: (key: string, options?: TranslationOptions) => string;
}

// =============================================================================
// Simple Translation Helpers Factory
// =============================================================================

/**
 * Create simple translation helpers for a specific language
 *
 * Returns tError and tSuccess functions that translate keys directly.
 * This is a simpler alternative to createResponseMessages for controllers
 * that need to translate custom keys.
 *
 * @param language - Language code
 * @returns Object with tError and tSuccess functions
 */
export function createTranslationHelpers(language: string = DEFAULT_LANGUAGE) {
  return {
    tSuccess: (key: string, options?: TranslationOptions) =>
      translateSuccess(key, language, options),
    tError: (key: string, options?: TranslationOptions) => translateError(key, language, options),
  };
}

// =============================================================================
// Response Translator Factory
// =============================================================================

/**
 * Create a response translator for a specific request
 *
 * @param req - Express request object (optional)
 * @returns Translator with success and error methods
 */
export function createResponseTranslator(req?: Request): ResponseTranslator {
  const language = req ? getLanguageFromRequest(req) : DEFAULT_LANGUAGE;

  return {
    language,
    success: (key: string, options?: TranslationOptions) =>
      translateSuccess(key, language, options),
    error: (key: string, options?: TranslationOptions) => translateError(key, language, options),
  };
}

// =============================================================================
// Response Messages Factory
// =============================================================================

/**
 * Create pre-built response messages for a specific language
 *
 * Provides a structured object with all common success and error messages
 * organized by domain (auth, user, student, etc.).
 *
 * @param language - Language code (defaults to English)
 * @returns Object with categorized message functions
 */
export function createResponseMessages(language: string = DEFAULT_LANGUAGE) {
  const tSuccess = (key: string, options?: TranslationOptions) =>
    translateSuccess(key, language, options);
  const tError = (key: string, options?: TranslationOptions) =>
    translateError(key, language, options);

  return {
    // =========================================================================
    // Authentication Messages
    // =========================================================================
    auth: {
      loginSuccess: () => tSuccess("auth.login_success"),
      logoutSuccess: () => tSuccess("auth.logout_success"),
      logoutAllSuccess: () => tSuccess("auth.logout_all_success"),
      registrationSuccess: () => tSuccess("auth.registration_success"),
      emailVerified: () => tSuccess("auth.email_verified"),
      passwordResetSent: () => tSuccess("auth.password_reset_sent"),
      passwordResetSuccess: () => tSuccess("auth.password_reset_success"),
      passwordChangeSuccess: () => tSuccess("auth.password_change_success"),
      tokensRefreshed: () => tSuccess("auth.tokens_refreshed"),
      profileRetrieved: () => tSuccess("auth.profile_retrieved"),
      profileUpdated: () => tSuccess("auth.profile_updated"),
      sessionsRetrieved: () => tSuccess("auth.sessions_retrieved"),
      sessionRevoked: () => tSuccess("auth.session_revoked"),
      sessionNotFound: () => tError("auth.session_not_found"),
      cannotRevokeCurrentSession: () => tError("auth.cannot_revoke_current_session"),
      entityAccountCreated: () => tSuccess("auth.entity_account_created"),
      accountRetrieved: () => tSuccess("auth.account_retrieved"),
      accountsRetrieved: () => tSuccess("auth.accounts_retrieved"),
      accountsDeleted: () => tSuccess("auth.accounts_deleted"),
      pushTokenRegistered: () => tSuccess("auth.push_token_registered"),
      pushTokenRemoved: () => tSuccess("auth.push_token_removed"),
      webPushSubscribed: () => tSuccess("auth.web_push_subscribed"),
      webPushUnsubscribed: () => tSuccess("auth.web_push_unsubscribed"),
      // Two-Factor Authentication
      twoFactorRequired: () => tSuccess("auth.two_factor_required"),
      twoFactorSetupInitiated: () => tSuccess("auth.two_factor_setup_initiated"),
      twoFactorEnabled: () => tSuccess("auth.two_factor_enabled"),
      twoFactorVerified: () => tSuccess("auth.two_factor_verified"),
      twoFactorEmailSent: () => tSuccess("auth.two_factor_email_sent"),
      twoFactorDisabled: () => tSuccess("auth.two_factor_disabled"),
      twoFactorSetupRequired: () => tSuccess("auth.two_factor_setup_required"),
      backupCodesRegenerated: () => tSuccess("auth.backup_codes_regenerated"),
      // Trusted Devices
      trustedDevicesRetrieved: () => tSuccess("auth.trusted_devices_retrieved"),
      trustedDeviceRevoked: () => tSuccess("auth.trusted_device_revoked"),
      allTrustedDevicesRevoked: () => tSuccess("auth.all_trusted_devices_revoked"),
      trustedDeviceNotFound: () => tError("auth.trusted_device_not_found"),
      noPassword: () => tError("auth.no_password"),
    },

    // =========================================================================
    // User Messages
    // =========================================================================
    user: {
      profileUpdated: () => tSuccess("user.profile_updated"),
      accountActivated: () => tSuccess("user.account_activated"),
      accountDeactivated: () => tSuccess("user.account_deactivated"),
      usersRetrieved: () => tSuccess("user.users_retrieved"),
      userRetrieved: () => tSuccess("user.user_retrieved"),
      userCreated: () => tSuccess("user.user_created"),
      userUpdated: () => tSuccess("user.user_updated"),
      userDeleted: () => tSuccess("user.user_deleted"),
      usersDeleted: () => tSuccess("user.users_deleted"),
    },

    // =========================================================================
    // Student Messages
    // =========================================================================
    student: {
      studentsRetrieved: () => tSuccess("student.students_retrieved"),
      studentRetrieved: () => tSuccess("student.student_retrieved"),
      studentRegistered: () => tSuccess("student.student_registered"),
      studentUpdated: () => tSuccess("student.student_updated"),
      studentDeleted: () => tSuccess("student.student_deleted"),
      studentsDeleted: () => tSuccess("student.students_deleted"),
      instructorsRetrieved: () => tSuccess("student.instructors_retrieved"),
      documentsRetrieved: () => tSuccess("student.documents_retrieved"),
      documentsGenerated: () => tSuccess("student.documents_generated"),
      documentGenerated: () => tSuccess("student.document_generated"),
      documentSigned: () => tSuccess("student.document_signed"),
      documentStatusRetrieved: () => tSuccess("student.document_status_retrieved"),
      classesAssigned: (count: number) => tSuccess("student.classes_assigned", { count }),
      classRemoved: (className: string) => tSuccess("student.class_removed", { className }),
      classesUpdated: () => tSuccess("student.classes_updated"),
      progressRetrieved: () => tSuccess("student.progress_retrieved"),
      formDependenciesRetrieved: () => tSuccess("student.form_dependencies_retrieved"),
      notFound: () => tError("student.not_found"),
    },

    // =========================================================================
    // Contact Messages
    // =========================================================================
    contact: {
      // Contact CRUD
      contactsRetrieved: () => tSuccess("contact.contacts_retrieved"),
      contactRetrieved: () => tSuccess("contact.contact_retrieved"),
      contactCreated: () => tSuccess("contact.contact_created"),
      contactUpdated: () => tSuccess("contact.contact_updated"),
      contactDeleted: () => tSuccess("contact.contact_deleted"),
      contactsDeleted: (count: number) => tSuccess("contact.contacts_deleted", { count }),
      // Favorites
      addedToFavorites: () => tSuccess("contact.added_to_favorites"),
      removedFromFavorites: () => tSuccess("contact.removed_from_favorites"),
      // Duplicates
      duplicatesFound: (count: number) => tSuccess("contact.duplicates_found", { count }),
      noDuplicatesFound: () => tSuccess("contact.no_duplicates_found"),
      // Stats
      statsRetrieved: () => tSuccess("contact.stats_retrieved"),
      // Entity links
      entityLinkAdded: () => tSuccess("contact.entity_link_added"),
      entityLinkRemoved: () => tSuccess("contact.entity_link_removed"),
      // Guardian links
      guardianLinkAdded: () => tSuccess("contact.guardian_link_added"),
      guardianLinkRemoved: () => tSuccess("contact.guardian_link_removed"),
      // Tags
      tagsRetrieved: () => tSuccess("contact.tags_retrieved"),
      tagRetrieved: () => tSuccess("contact.tag_retrieved"),
      tagCreated: () => tSuccess("contact.tag_created"),
      tagUpdated: () => tSuccess("contact.tag_updated"),
      tagDeleted: () => tSuccess("contact.tag_deleted"),
      tagsDeleted: (count: number) => tSuccess("contact.tags_deleted", { count }),
      tagsUpdated: () => tSuccess("contact.tags_updated"),
      predefinedTagsCreated: (count: number) =>
        tSuccess("contact.predefined_tags_created", { count }),
    },

    // =========================================================================
    // Cost Estimate Messages
    // =========================================================================
    costEstimate: {
      costEstimatesRetrieved: () => tSuccess("costEstimate.cost_estimates_retrieved"),
      costEstimateRetrieved: () => tSuccess("costEstimate.cost_estimate_retrieved"),
      costEstimateCreated: () => tSuccess("costEstimate.cost_estimate_created"),
      costEstimateUpdated: () => tSuccess("costEstimate.cost_estimate_updated"),
      costEstimateDeleted: () => tSuccess("costEstimate.cost_estimate_deleted"),
      pdfGenerated: () => tSuccess("costEstimate.pdf_generated"),
      pdfRetrieved: () => tSuccess("costEstimate.pdf_retrieved"),
      emailSent: () => tSuccess("costEstimate.email_sent"),
      conversionDataRetrieved: () => tSuccess("costEstimate.conversion_data_retrieved"),
    },

    // =========================================================================
    // Document Messages
    // =========================================================================
    document: {
      templateCreated: () => tSuccess("document.template_created"),
      templateUpdated: () => tSuccess("document.template_updated"),
      templatesRetrieved: () => tSuccess("document.templates_retrieved"),
      templateDeleted: () => tSuccess("document.template_deleted"),
      documentGenerated: () => tSuccess("document.document_generated"),
      documentSigned: () => tSuccess("document.document_signed"),
      documentsRetrieved: () => tSuccess("document.documents_retrieved"),
      downloadUrlGenerated: () => tSuccess("document.download_url_generated"),
      documentsExported: () => tSuccess("document.documents_exported"),
      expiringDocumentsRetrieved: () => tSuccess("document.expiring_documents_retrieved"),
    },

    // =========================================================================
    // General Messages
    // =========================================================================
    general: {
      operationCompleted: () => tSuccess("general.operation_completed"),
      dataSaved: () => tSuccess("general.data_saved"),
      dataDeleted: () => tSuccess("general.data_deleted"),
      recordDeleted: () => tSuccess("general.record_deleted"),
      recordsDeleted: () => tSuccess("general.records_deleted"),
      lessonDeleted: () => tSuccess("general.lesson_deleted"),
      lessonsDeleted: () => tSuccess("general.lessons_deleted"),
      entryTypeDeleted: () => tSuccess("general.entry_type_deleted"),
      changesApplied: () => tSuccess("general.changes_applied"),
      emailSent: () => tSuccess("general.email_sent"),
    },

    // =========================================================================
    // Admin Messages
    // =========================================================================
    admin: {
      cronJobsStatusRetrieved: () => tSuccess("admin.cron_jobs_status_retrieved"),
      sessionStatisticsRetrieved: () => tSuccess("admin.session_statistics_retrieved"),
      sessionCleanupCompleted: () => tSuccess("admin.session_cleanup_completed"),
      sessionCleanupFailed: () => tSuccess("admin.session_cleanup_failed"),
      cleanupTestCompleted: () => tSuccess("admin.cleanup_test_completed"),
      detailedSessionInfoRetrieved: () => tSuccess("admin.detailed_session_info_retrieved"),
      courseStatusUpdateTriggered: () => tSuccess("admin.course_status_update_triggered"),
      courseStatusUpdateFailed: () => tSuccess("admin.course_status_update_failed"),
      courseStatusUpdateError: () => tSuccess("admin.course_status_update_error"),
      loginLogCleanupTriggered: () => tSuccess("admin.login_log_cleanup_triggered"),
      loginLogCleanupFailed: () => tSuccess("admin.login_log_cleanup_failed"),
      loginLogCleanupError: () => tSuccess("admin.login_log_cleanup_error"),
    },

    // =========================================================================
    // Role Messages
    // =========================================================================
    role: {
      assigned: () => tSuccess("role.assigned"),
      removed: () => tSuccess("role.removed"),
      created: () => tSuccess("role.created"),
      updated: () => tSuccess("role.updated"),
      deleted: () => tSuccess("role.deleted"),
    },

    // =========================================================================
    // File Messages
    // =========================================================================
    file: {
      fileUploaded: () => tSuccess("file.fileUploaded"),
      filesUploaded: () => tSuccess("file.filesUploaded"),
      fileUpdated: () => tSuccess("file.fileUpdated"),
      fileRetrieved: () => tSuccess("file.fileRetrieved"),
      filesRetrieved: () => tSuccess("file.filesRetrieved"),
      fileDeleted: () => tSuccess("file.fileDeleted"),
      filesDeleted: () => tSuccess("file.filesDeleted"),
      analyticsRetrieved: () => tSuccess("file.analyticsRetrieved"),
      // Legacy aliases
      uploaded: () => tSuccess("file.fileUploaded"),
      deleted: () => tSuccess("file.fileDeleted"),
    },

    // =========================================================================
    // Appointment Messages
    // =========================================================================
    appointment: {
      created: () => tSuccess("appointment.created"),
      updated: () => tSuccess("appointment.updated"),
      cancelled: () => tSuccess("appointment.cancelled"),
      confirmed: () => tSuccess("appointment.confirmed"),
      deleted: () => tSuccess("appointment.deleted"),
      deletedMultiple: () => tSuccess("appointment.deleted_multiple"),
    },

    // =========================================================================
    // Lesson Messages
    // =========================================================================
    lesson: {
      created: () => tSuccess("lesson.created"),
      updated: () => tSuccess("lesson.updated"),
      retrieved: () => tSuccess("lesson.retrieved"),
      lessonsRetrieved: () => tSuccess("lesson.lessons_retrieved"),
      instructorTheoryLessonsRetrieved: () =>
        tSuccess("lesson.instructor_theory_lessons_retrieved"),
      chaptersRetrieved: () => tSuccess("lesson.chapters_retrieved"),
    },

    // =========================================================================
    // Attendance Messages
    // =========================================================================
    attendance: {
      retrieved: () => tSuccess("attendance.retrieved"),
      attendancesRetrieved: () => tSuccess("attendance.attendances_retrieved"),
      updated: () => tSuccess("attendance.updated"),
      signed: () => tSuccess("attendance.signed"),
      bulkUpdated: () => tSuccess("attendance.bulk_updated"),
      bulkSigned: (count: number) => tSuccess("attendance.bulk_signed", { count }),
    },

    // =========================================================================
    // Lesson Template Messages
    // =========================================================================
    lessonTemplate: {
      templateCreated: () => tSuccess("lessonTemplate.templateCreated"),
      templateUpdated: () => tSuccess("lessonTemplate.templateUpdated"),
      templateRetrieved: () => tSuccess("lessonTemplate.templateRetrieved"),
      templatesRetrieved: () => tSuccess("lessonTemplate.templatesRetrieved"),
      templateDeleted: () => tSuccess("lessonTemplate.templateDeleted"),
    },

    // =========================================================================
    // Course Messages
    // =========================================================================
    course: {
      created: () => tSuccess("course.created"),
      updated: () => tSuccess("course.updated"),
      retrieved: () => tSuccess("course.retrieved"),
      coursesRetrieved: () => tSuccess("course.courses_retrieved"),
      deleted: () => tSuccess("course.deleted"),
      coursesDeleted: () => tSuccess("course.courses_deleted"),
    },

    // =========================================================================
    // Test Plan Messages
    // =========================================================================
    testPlan: {
      retrieved: () => tSuccess("testPlan.retrieved"),
      testPlansRetrieved: () => tSuccess("testPlan.test_plans_retrieved"),
      availablePlansRetrieved: () => tSuccess("testPlan.available_plans_retrieved"),
      created: () => tSuccess("testPlan.created"),
      updated: () => tSuccess("testPlan.updated"),
      deleted: () => tSuccess("testPlan.deleted"),
      testPlansDeleted: () => tSuccess("testPlan.test_plans_deleted"),
    },

    // =========================================================================
    // Notification Messages
    // =========================================================================
    notification: {
      retrieved: () => tSuccess("notification.retrieved"),
      retrievedSingle: () => tSuccess("notification.retrieved_single"),
      markedRead: () => tSuccess("notification.marked_read"),
      markedAllRead: () => tSuccess("notification.marked_all_read"),
      archived: () => tSuccess("notification.archived"),
      deleted: () => tSuccess("notification.deleted"),
      deletedAll: () => tSuccess("notification.deleted_all"),
      unreadCountRetrieved: () => tSuccess("notification.unread_count_retrieved"),
      statsRetrieved: () => tSuccess("notification.stats_retrieved"),
    },

    // =========================================================================
    // Student Request Messages
    // =========================================================================
    studentRequest: {
      created: () => tSuccess("studentRequest.created"),
      autoApproved: () => tSuccess("studentRequest.autoApproved"),
      approved: () => tSuccess("studentRequest.approved"),
      rejected: () => tSuccess("studentRequest.rejected"),
      cancelled: () => tSuccess("studentRequest.cancelled"),
    },

    // =========================================================================
    // Data Retention Messages
    // =========================================================================
    retention: {
      // Config messages
      configsRetrieved: () => tSuccess("retention.configs_retrieved"),
      configRetrieved: () => tSuccess("retention.config_retrieved"),
      configNotFound: () => tError("retention.config_not_found"),
      configUpdated: () => tSuccess("retention.config_updated"),
      configHistoryRetrieved: () => tSuccess("retention.config_history_retrieved"),
      // Deletion messages
      deletionPreviewRetrieved: () => tSuccess("retention.deletion_preview_retrieved"),
      entityHardDeleted: () => tSuccess("retention.entity_hard_deleted"),
      entitySoftDeleted: () => tSuccess("retention.entity_soft_deleted"),
      entitiesDeleted: (params: { hardDeleted: number; softDeleted: number; blocked: number }) =>
        tSuccess("retention.entities_deleted", params),
      entityRestored: () => tSuccess("retention.entity_restored"),
      // Cleanup messages
      cleanupStatusRetrieved: () => tSuccess("retention.cleanup_status_retrieved"),
      cleanupPreviewRetrieved: () => tSuccess("retention.cleanup_preview_retrieved"),
      cleanupCompleted: () => tSuccess("retention.cleanup_completed"),
      // Log messages
      logsRetrieved: () => tSuccess("retention.logs_retrieved"),
      logStatsRetrieved: () => tSuccess("retention.log_stats_retrieved"),
      // Hold messages
      holdsRetrieved: () => tSuccess("retention.holds_retrieved"),
      holdPlaced: () => tSuccess("retention.hold_placed"),
      holdReleased: () => tSuccess("retention.hold_released"),
      holdMissingFields: () => tError("retention.hold_missing_fields"),
    },

    // =========================================================================
    // License Messages
    // =========================================================================
    license: {
      // Existing licenses
      existingLicensesRetrieved: () => tSuccess("license.existing_licenses_retrieved"),
      existingLicenseCreated: () => tSuccess("license.existing_license_created"),
      existingLicenseUpdated: () => tSuccess("license.existing_license_updated"),
      existingLicenseDeleted: () => tSuccess("license.existing_license_deleted"),
      // Compliance documents
      complianceDocumentsRetrieved: () => tSuccess("license.compliance_documents_retrieved"),
      complianceDocumentCreated: () => tSuccess("license.compliance_document_created"),
      complianceDocumentUpdated: () => tSuccess("license.compliance_document_updated"),
      complianceDocumentDeleted: () => tSuccess("license.compliance_document_deleted"),
      // Exams
      examsRetrieved: () => tSuccess("license.exams_retrieved"),
      examRetrieved: () => tSuccess("license.exam_retrieved"),
      examStatsRetrieved: () => tSuccess("license.exam_stats_retrieved"),
      examCreated: () => tSuccess("license.exam_created"),
      examUpdated: () => tSuccess("license.exam_updated"),
      examDeleted: () => tSuccess("license.exam_deleted"),
      // Applications
      applicationsRetrieved: () => tSuccess("license.applications_retrieved"),
      applicationRetrieved: () => tSuccess("license.application_retrieved"),
      applicationCreated: () => tSuccess("license.application_created"),
      applicationUpdated: () => tSuccess("license.application_updated"),
      applicationDeleted: () => tSuccess("license.application_deleted"),
      // Validation
      eligibilityValidated: () => tSuccess("license.eligibility_validated"),
      validationCompleted: () => tSuccess("license.validation_completed"),
      // Prerequisites & Rules
      prerequisitesRetrieved: () => tSuccess("license.prerequisites_retrieved"),
      prerequisiteCreated: () => tSuccess("license.prerequisite_created"),
      prerequisiteUpdated: () => tSuccess("license.prerequisite_updated"),
      prerequisiteDeleted: () => tSuccess("license.prerequisite_deleted"),
      creditRulesRetrieved: () => tSuccess("license.credit_rules_retrieved"),
      creditRuleCreated: () => tSuccess("license.credit_rule_created"),
      creditRuleUpdated: () => tSuccess("license.credit_rule_updated"),
      creditRuleDeleted: () => tSuccess("license.credit_rule_deleted"),
      defaultRulesImported: () => tSuccess("license.default_rules_imported"),
    },

    // =========================================================================
    // Regulatory Messages
    // =========================================================================
    // =========================================================================
    // ADK (Ausbildungsdiagrammkarte) Messages
    // =========================================================================
    adk: {
      curriculumRetrieved: () => tSuccess("adk.curriculum_retrieved"),
      topicRetrieved: () => tSuccess("adk.topic_retrieved"),
      topicCreated: () => tSuccess("adk.topic_created"),
      topicUpdated: () => tSuccess("adk.topic_updated"),
      topicDeleted: () => tSuccess("adk.topic_deleted"),
      ratingsCreated: () => tSuccess("adk.ratings_created"),
      ratingsRetrieved: () => tSuccess("adk.ratings_retrieved"),
      ratingUpdated: () => tSuccess("adk.rating_updated"),
      ratingDeleted: () => tSuccess("adk.rating_deleted"),
      progressRetrieved: () => tSuccess("adk.progress_retrieved"),
      grundfahraufgabenRetrieved: () => tSuccess("adk.grundfahraufgaben_retrieved"),
      pdfGenerated: () => tSuccess("adk.pdf_generated"),
    },

    regulatory: {
      grundstoffStatusRetrieved: () => tSuccess("regulatory.grundstoff_status_retrieved"),
      theoryEligibilityRetrieved: () => tSuccess("regulatory.theory_eligibility_retrieved"),
      practicalEligibilityRetrieved: () => tSuccess("regulatory.practical_eligibility_retrieved"),
      regulatoryStatusRetrieved: () => tSuccess("regulatory.regulatory_status_retrieved"),
      classInclusionsRetrieved: () => tSuccess("regulatory.class_inclusions_retrieved"),
      b197StatusRetrieved: () => tSuccess("regulatory.b197_status_retrieved"),
      dClassRequirementsRetrieved: () => tSuccess("regulatory.d_class_requirements_retrieved"),
      trainingCompletionRetrieved: () => tSuccess("regulatory.training_completion_retrieved"),
    },

    // =========================================================================
    // Instructor Messages
    // =========================================================================
    instructor: {
      mobileSettingsUpdated: () => tSuccess("instructor.mobile_settings_updated"),
      mobileSessionsRevoked: () => tSuccess("instructor.mobile_sessions_revoked"),
      mobileSessionRevoked: () => tSuccess("instructor.mobile_session_revoked"),
    },

    // =========================================================================
    // Error Messages
    // =========================================================================
    error: {
      auth: {
        invalidCredentials: () => tError("auth.invalid_credentials"),
        accountNotFound: () => tError("auth.account_not_found"),
        accountDeactivated: () => tError("auth.account_deactivated"),
        authenticationRequired: () => tError("auth.authentication_required"),
        invalidToken: () => tError("auth.invalid_token"),
        accessDenied: () => tError("auth.access_denied"),
        mobileAccessDisabled: () => tError("auth.mobile_access_disabled"),
        mobileFeatureDisabled: () => tError("auth.mobile_feature_disabled"),
        contractExpired: () => tError("auth.contract_expired"),
        roleMismatch: (expected: string, actual: string) =>
          tError("auth.role_mismatch", { expected, actual }),
        noPassword: () => tError("auth.no_password"),
        accountLocked: (options: { minutes: number }) =>
          tError("auth.account_locked", { minutes: options.minutes }),
        rateLimited: () => tError("auth.rate_limited"),
        tooManyFailedAttempts: (options: { remaining: number }) =>
          tError("auth.too_many_failed_attempts", { remaining: options.remaining }),
        sessionNotFound: () => tError("auth.session_not_found"),
      },
      /** General unauthorized error */
      unauthorized: () => tError("auth.authentication_required"),
      /** Validation errors */
      validation: {
        idsRequired: () => tError("validation.ids_required"),
        invalidValue: (field: string) => tError("validation.invalid_value", { field }),
      },
      twoFactor: {
        notEnabled: () => tError("twoFactor.not_enabled"),
        alreadyEnabled: () => tError("twoFactor.already_enabled"),
        invalidCode: () => tError("twoFactor.invalid_code"),
        codeExpired: () => tError("twoFactor.code_expired"),
        setupRequired: () => tError("twoFactor.setup_required"),
        tooManyAttempts: () => tError("twoFactor.too_many_attempts"),
        noBackupCodes: () => tError("twoFactor.no_backup_codes"),
        backupCodeUsed: () => tError("twoFactor.backup_code_used"),
        invalidBackupCode: () => tError("twoFactor.invalid_backup_code"),
        emailSendFailed: () => tError("twoFactor.email_send_failed"),
        notFound: () => tError("twoFactor.not_found"),
      },
      admin: {
        invalidDaysParameter: () => tError("admin.invalid_days_parameter"),
      },
      role: {
        accountIdRequired: () => tError("role.account_id_required"),
        accountIdAndRoleIdRequired: () => tError("role.account_id_and_role_id_required"),
        roleNameRequired: () => tError("role.role_name_required"),
        notFound: () => tError("role.not_found"),
        systemRoleProtected: () => tError("role.system_role_protected"),
        nameExists: () => tError("role.name_exists"),
        hasUsers: () => tError("role.has_users"),
      },
      user: {
        userNotFound: () => tError("user.user_not_found"),
        invalidUserData: () => tError("user.invalid_user_data"),
        userCreationFailed: () => tError("user.user_creation_failed"),
        userUpdateFailed: () => tError("user.user_update_failed"),
        userDeletionFailed: () => tError("user.user_deletion_failed"),
        noUserIdProvided: () => tError("user.no_user_id_provided"),
        invalidUserIds: () => tError("user.invalid_user_ids"),
      },
      student: {
        studentNotFound: () => tError("student.student_not_found"),
        invalidStudentData: () => tError("student.invalid_student_data"),
        studentCreationFailed: () => tError("student.student_creation_failed"),
        studentUpdateFailed: () => tError("student.student_update_failed"),
        studentDeletionFailed: () => tError("student.student_deletion_failed"),
        noStudentIdProvided: () => tError("student.no_student_id_provided"),
        invalidStudentIds: () => tError("student.invalid_student_ids"),
        documentGenerationFailed: () => tError("student.document_generation_failed"),
        documentSigningFailed: () => tError("student.document_signing_failed"),
        noSignatureFile: () => tError("student.no_signature_file"),
        invalidTemplateIds: () => tError("student.invalid_template_ids"),
      },
      document: {
        templateNotFound: () => tError("document.template_not_found"),
        documentNotFound: () => tError("document.document_not_found"),
        templateCreationFailed: () => tError("document.template_creation_failed"),
        templateUpdateFailed: () => tError("document.template_update_failed"),
        templateDeletionFailed: () => tError("document.template_deletion_failed"),
        documentGenerationFailed: () => tError("document.document_generation_failed"),
        documentSigningFailed: () => tError("document.document_signing_failed"),
        invalidDocumentData: () => tError("document.invalid_document_data"),
        duplicateTemplate: () => tError("document.duplicate_template"),
        templateHasActiveDocuments: () => tError("document.template_has_active_documents"),
        missingTemplateContent: () => tError("document.missing_template_content"),
        invalidVariableData: () => tError("document.invalid_variable_data"),
      },
      file: {
        uploadFailed: () => tError("file.upload_failed"),
        fileTooLarge: () => tError("file.file_too_large"),
        invalidFileType: () => tError("file.invalid_file_type"),
        fileNotFound: () => tError("file.file_not_found"),
        noFileUploaded: () => tError("file.no_file_uploaded"),
      },
      license: {
        licenseNotFound: () => tError("license.license_not_found"),
        existingLicenseNotFound: () => tError("license.existing_license_not_found"),
        prerequisiteNotFound: () => tError("license.prerequisite_not_found"),
        creditRuleNotFound: () => tError("license.credit_rule_not_found"),
        examNotFound: () => tError("license.exam_not_found"),
        applicationNotFound: () => tError("license.application_not_found"),
        complianceDocumentNotFound: () => tError("license.compliance_document_not_found"),
        cannotDeleteLicenseHasDependents: (dependentClasses: string) =>
          tError("license.cannot_delete_license_has_dependents", { dependentClasses }),
        alreadyExists: () => tError("license.already_exists"),
        duplicatePrerequisite: () => tError("license.duplicate_prerequisite"),
        duplicateCreditRule: () => tError("license.duplicate_credit_rule"),
        classIdRequired: () => tError("license.class_id_required"),
        issueDateRequired: () => tError("license.issue_date_required"),
        documentTypeRequired: () => tError("license.document_type_required"),
        examTypeRequired: () => tError("license.exam_type_required"),
        scheduledDateRequired: () => tError("license.scheduled_date_required"),
        birthdayRequired: () => tError("license.birthday_required"),
        classIdsRequired: () => tError("license.class_ids_required"),
        targetClassIdRequired: () => tError("license.target_class_id_required"),
        minAgeRequired: () => tError("license.min_age_required"),
        creditTypeRequired: () => tError("license.credit_type_required"),
        creditValueRequired: () => tError("license.credit_value_required"),
        trainingTypeRequired: () => tError("license.training_type_required"),
        examBookingNotEligible: () => tError("license.exam_booking_not_eligible"),
        studentNotEnrolled: () => tError("license.student_not_enrolled"),
        cannotReapply: (reason: string) => tError("license.cannot_reapply", { reason }),
      },
      studentRequest: {
        notFound: () => tError("studentRequest.not_found"),
        alreadyAssigned: () => tError("studentRequest.already_assigned"),
        pendingRequestExists: () => tError("studentRequest.pending_request_exists"),
        cannotRequestOwnStudent: () => tError("studentRequest.cannot_request_own_student"),
        notAuthorized: () => tError("studentRequest.not_authorized"),
        invalidStatus: () => tError("studentRequest.invalid_status"),
        missingFields: () => tError("validation.missingFields"),
        invalidReason: () => tError("validation.invalidField", { field: "reason" }),
        invalidRejectionReason: () =>
          tError("validation.invalidField", { field: "rejection_reason" }),
      },
      costEstimate: {
        notFound: () => tError("costEstimate.not_found"),
        cannotUpdateSent: () => tError("costEstimate.cannot_update_sent"),
        classNotFound: () => tError("costEstimate.class_not_found"),
        priceListNotFound: () => tError("costEstimate.price_list_not_found"),
        studentNotFound: () => tError("costEstimate.student_not_found"),
        pdfNotGenerated: () => tError("costEstimate.pdf_not_generated"),
        emailRequired: () => tError("costEstimate.email_required"),
      },
      stripe: {
        concurrent_payment: () => tError("stripe.concurrent_payment"),
        invoice_already_fully_paid: (options: { invoiceNumber: string }) =>
          tError("stripe.invoice_already_fully_paid", options),
        invoice_not_payable: (options: { invoiceNumber: string; status: string }) =>
          tError("stripe.invoice_not_payable", options),
        amount_mismatch: (options: { requestedAmount: string; actualBalance: string }) =>
          tError("stripe.amount_mismatch", options),
        amount_must_be_positive: () => tError("stripe.amount_must_be_positive"),
        invalid_payment_type: () => tError("stripe.invalid_payment_type"),
        consent_required: () => tError("stripe.consent_required"),
        consent_info_required: () => tError("stripe.consent_info_required"),
        minimum_amount: (options: { amount: string }) => tError("stripe.minimum_amount", options),
        invalid_refund_destination: () => tError("stripe.invalid_refund_destination"),
        missing_signature: () => tError("stripe.missing_signature"),
        invalid_webhook_body: () => tError("stripe.invalid_webhook_body"),
        payment_method_not_owned: () => tError("stripe.payment_method_not_owned"),
        payment_method_inactive: () => tError("stripe.payment_method_inactive"),
        fee_absorbed_invalid: () => tError("stripe.fee_absorbed_invalid"),
        address_required: () => tError("stripe.address_required"),
        display_name_required: () => tError("stripe.display_name_required"),
        success_cancel_urls_required: () => tError("stripe.success_cancel_urls_required"),
        payment_method_type_invalid: () => tError("stripe.payment_method_type_invalid"),
        account_holder_required: () => tError("stripe.account_holder_required"),
      },
      /** Generic error translation for custom keys */
      general: (key: string, options?: TranslationOptions) => tError(key, options),
    },
  };
}

// =============================================================================
// Language Extraction Utilities
// =============================================================================

/**
 * Get language from request object with comprehensive fallback chain
 *
 * Priority order:
 * 1. Accept-Language header (mobile clients explicitly send this)
 * 2. i18next middleware method
 * 3. req.language property
 * 4. Language cookie
 * 5. Default to German (primary app language)
 *
 * @param req - Request object (can be partial)
 * @returns Language code
 */
export function getLanguageFromReq(req: unknown): SupportedLanguage {
  const request = req as Record<string, unknown> | undefined;

  // 1. Check Accept-Language header first (mobile clients explicitly send this)
  const headers = request?.headers as Record<string, string> | undefined;
  const acceptLanguage = headers?.["accept-language"];
  if (acceptLanguage) {
    const lang = acceptLanguage.split(",")[0]?.split("-")[0]?.toLowerCase();
    if (lang === "de" || lang === "en") {
      return lang;
    }
  }

  // 2. Try i18next middleware method
  if (typeof request?.getLanguage === "function") {
    const lang = (request.getLanguage as () => string)();
    if (lang === "de" || lang === "en") {
      return lang;
    }
  }

  // 3. Try language property (set by middleware)
  const langProp = request?.language;
  if (langProp === "de" || langProp === "en") {
    return langProp;
  }

  // 4. Try language cookie
  const cookies = request?.cookies as Record<string, string> | undefined;
  const cookieLanguage = cookies?.language;
  if (cookieLanguage === "de" || cookieLanguage === "en") {
    return cookieLanguage;
  }

  // 5. Default to German (primary app language)
  return PRIMARY_LANGUAGE;
}

// Re-export types for convenience
export type { SupportedLanguage, TranslationOptions };
