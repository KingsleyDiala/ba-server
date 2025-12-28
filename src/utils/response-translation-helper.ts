import { Request } from "express";
import { translateSuccess, translateError, getLanguageFromRequest } from "./translate.js";

/**
 * Helper to create translated response messages
 */
export function createResponseTranslator(req?: Request) {
  const language = req ? getLanguageFromRequest(req) : "en";

  return {
    language,
    success: (key: string, options?: any) => translateSuccess(key, language, options),
    error: (key: string, options?: any) => translateError(key, language, options),
  };
}

/**
 * Create response messages object for a specific language
 */
export function createResponseMessages(language: string = "en") {
  const tSuccess = (key: string, options?: any) => translateSuccess(key, language, options);
  const tError = (key: string, options?: any) => translateError(key, language, options);

  return {
    // Authentication messages
    auth: {
      loginSuccess: () => tSuccess("auth.login_success"),
      logoutSuccess: () => tSuccess("auth.logout_success"),
      logoutAllSuccess: () => tSuccess("auth.logout_all_success"),
      registrationSuccess: () => tSuccess("auth.registration_success"),
      emailVerified: () => tSuccess("auth.email_verified"),
      passwordResetSent: () => tSuccess("auth.password_reset_sent"),
      passwordResetSuccess: () => tSuccess("auth.password_reset_success"),
      tokensRefreshed: () => tSuccess("auth.tokens_refreshed"),
      profileRetrieved: () => tSuccess("auth.profile_retrieved"),
      profileUpdated: () => tSuccess("auth.profile_updated"),
      sessionsRetrieved: () => tSuccess("auth.sessions_retrieved"),
      entityAccountCreated: () => tSuccess("auth.entity_account_created"),
      accountRetrieved: () => tSuccess("auth.account_retrieved"),
      accountsRetrieved: () => tSuccess("auth.accounts_retrieved"),
      accountsDeleted: () => tSuccess("auth.accounts_deleted"),
      pushTokenRegistered: () => tSuccess("auth.push_token_registered"),
      pushTokenRemoved: () => tSuccess("auth.push_token_removed"),
    },

    // User messages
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

    // Student messages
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
      formDependenciesRetrieved: () => tSuccess("student.form_dependencies_retrieved"),
      notFound: () => tError("student.not_found"),
    },

    // Document messages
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

    // General messages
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

    // Admin messages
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

    // Role messages
    role: {
      assigned: () => tSuccess("role.assigned"),
      removed: () => tSuccess("role.removed"),
      created: () => tSuccess("role.created"),
    },

    // File messages
    file: {
      fileUploaded: () => tSuccess("file.fileUploaded"),
      filesUploaded: () => tSuccess("file.filesUploaded"),
      fileUpdated: () => tSuccess("file.fileUpdated"),
      fileRetrieved: () => tSuccess("file.fileRetrieved"),
      filesRetrieved: () => tSuccess("file.filesRetrieved"),
      fileDeleted: () => tSuccess("file.fileDeleted"),
      filesDeleted: () => tSuccess("file.filesDeleted"),
      analyticsRetrieved: () => tSuccess("file.analyticsRetrieved"),
      // Legacy support
      uploaded: () => tSuccess("file.fileUploaded"),
      deleted: () => tSuccess("file.fileDeleted"),
    },

    // Appointment messages
    appointment: {
      created: () => tSuccess("appointment.created"),
      updated: () => tSuccess("appointment.updated"),
      cancelled: () => tSuccess("appointment.cancelled"),
      confirmed: () => tSuccess("appointment.confirmed"),
      deleted: () => tSuccess("appointment.deleted"),
      deletedMultiple: () => tSuccess("appointment.deleted_multiple"),
    },

    // Lesson messages
    lesson: {
      created: () => tSuccess("lesson.created"),
      updated: () => tSuccess("lesson.updated"),
      retrieved: () => tSuccess("lesson.retrieved"),
      lessonsRetrieved: () => tSuccess("lesson.lessons_retrieved"),
      chaptersRetrieved: () => tSuccess("lesson.chapters_retrieved"),
    },

    // Attendance messages
    attendance: {
      retrieved: () => tSuccess("attendance.retrieved"),
      attendancesRetrieved: () => tSuccess("attendance.attendances_retrieved"),
      updated: () => tSuccess("attendance.updated"),
      signed: () => tSuccess("attendance.signed"),
      bulkUpdated: () => tSuccess("attendance.bulk_updated"),
    },

    // Lesson Template messages
    lessonTemplate: {
      templateCreated: () => tSuccess("lessonTemplate.templateCreated"),
      templateUpdated: () => tSuccess("lessonTemplate.templateUpdated"),
      templateRetrieved: () => tSuccess("lessonTemplate.templateRetrieved"),
      templatesRetrieved: () => tSuccess("lessonTemplate.templatesRetrieved"),
      templateDeleted: () => tSuccess("lessonTemplate.templateDeleted"),
    },

    // Course messages
    course: {
      created: () => tSuccess("course.created"),
      updated: () => tSuccess("course.updated"),
      retrieved: () => tSuccess("course.retrieved"),
      coursesRetrieved: () => tSuccess("course.courses_retrieved"),
      deleted: () => tSuccess("course.deleted"),
      coursesDeleted: () => tSuccess("course.courses_deleted"),
    },

    // Test Plan messages
    testPlan: {
      retrieved: () => tSuccess("testPlan.retrieved"),
      testPlansRetrieved: () => tSuccess("testPlan.test_plans_retrieved"),
      availablePlansRetrieved: () => tSuccess("testPlan.available_plans_retrieved"),
      created: () => tSuccess("testPlan.created"),
      updated: () => tSuccess("testPlan.updated"),
      deleted: () => tSuccess("testPlan.deleted"),
      testPlansDeleted: () => tSuccess("testPlan.test_plans_deleted"),
    },

    // Notification messages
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

    // License messages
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

    // Error messages (for consistency)
    error: {
      auth: {
        invalidCredentials: () => tError("auth.invalid_credentials"),
        accountNotFound: () => tError("auth.account_not_found"),
        accountDeactivated: () => tError("auth.account_deactivated"),
        authenticationRequired: () => tError("auth.authentication_required"),
        invalidToken: () => tError("auth.invalid_token"),
        accessDenied: () => tError("auth.access_denied"),
        roleMismatch: (expected: string, actual: string) =>
          tError("auth.role_mismatch", { expected, actual }),
      },
      admin: {
        invalidDaysParameter: () => tError("admin.invalid_days_parameter"),
      },
      role: {
        accountIdRequired: () => tError("role.account_id_required"),
        accountIdAndRoleIdRequired: () => tError("role.account_id_and_role_id_required"),
        roleNameRequired: () => tError("role.role_name_required"),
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
      },
      general: (key: string, options?: any) => tError(key, options),
    },
  };
}

/**
 * Get language from request object (with fallback)
 * Prioritizes Accept-Language header for mobile clients, then falls back to middleware/cookies
 */
export function getLanguageFromReq(req: any): string {
  // 1. PRIORITY: Check Accept-Language header first (mobile clients explicitly send this)
  // This takes precedence because mobile clients set their locale directly in the header
  const acceptLanguage = req?.headers?.["accept-language"];
  if (acceptLanguage) {
    // Extract first language code (e.g., "en-US,en;q=0.9" -> "en")
    const lang = acceptLanguage.split(",")[0]?.split("-")[0]?.toLowerCase();
    if (lang === "de" || lang === "en") {
      return lang;
    }
  }

  // 2. Try i18next middleware method (for web clients with proper cookies)
  if (req?.getLanguage) {
    return req.getLanguage();
  }

  // 3. Try language property (set by middleware)
  if (req?.language) {
    return req.language;
  }

  // 4. Try language cookie
  const cookieLanguage = req?.cookies?.language;
  if (cookieLanguage === "de" || cookieLanguage === "en") {
    return cookieLanguage;
  }

  // 5. Default to German (primary app language)
  return "de";
}
