import { translateError, translateSuccess } from "./translate.js";

/**
 * Service-level translation helper for backend services
 * Uses default language (English) since services don't have access to request context
 */
export function createServiceMessages(language: string = "en") {
  const tError = (key: string, options?: any) => translateError(key, language, options);
  const tSuccess = (key: string, options?: any) => translateSuccess(key, language, options);

  return {
    // Server/General errors
    server: {
      internalError: () => tError("server.internal_error"),
      notFound: () => tError("server.not_found"),
      unauthorized: () => tError("server.unauthorized"),
      forbidden: () => tError("server.forbidden"),
      badRequest: () => tError("server.bad_request"),
      conflict: () => tError("server.conflict"),
    },

    // Authentication service errors
    auth: {
      accountNotFound: () => tError("auth.account_not_found"),
      invalidCredentials: () => tError("auth.invalid_credentials"),
      loginFailed: () => tError("auth.login_failed"),
      accountInactive: () => tError("auth.account_inactive"),
      accountDeactivated: () => tError("auth.account_deactivated"),
      sessionExpired: () => tError("auth.session_expired"),
      insufficientPermissions: () => tError("auth.insufficient_permissions"),
      invalidTokenType: () => tError("auth.invalid_token_type"),
      sessionNotFound: () => tError("auth.session_not_found"),
      invalidAccessToken: () => tError("auth.invalid_access_token"),
      accessTokenExpired: () => tError("auth.access_token_expired"),
      refreshTokenNotFound: () => tError("auth.refresh_token_not_found"),
      invalidRefreshToken: () => tError("auth.invalid_refresh_token"),
      refreshTokenExpired: () => tError("auth.refresh_token_expired"),
      noPasswordSet: () => tError("auth.no_password_set"),
      currentPasswordIncorrect: () => tError("auth.current_password_incorrect"),
      passwordMustBeDifferent: () => tError("auth.password_must_be_different"),
      jwtSecretNotSet: () => tError("auth.jwt_secret_not_set"),
      invalidToken: () => tError("auth.invalid_token"),
      tokenInvalid: () => tError("auth.token_invalid"),
      authenticationRequired: () => tError("auth.authentication_required"),
    },

    // Database service errors
    database: {
      connectionFailed: () => tError("database.connection_failed"),
      queryFailed: () => tError("database.query_failed"),
      transactionFailed: () => tError("database.transaction_failed"),
      recordNotFound: () => tError("database.record_not_found"),
    },

    // File service errors
    file: {
      uploadFailed: () => tError("file.upload_failed"),
      fileTooLarge: () => tError("file.file_too_large"),
      invalidFileType: () => tError("file.invalid_file_type"),
      fileNotFound: () => tError("file.file_not_found"),
      noFileUploaded: () => tError("file.no_file_uploaded"),
      noFilesProvided: () => tError("file.no_files_provided"),
      noFileIdProvided: () => tError("file.no_file_id_provided"),
    },

    // Validation service errors
    validation: {
      idRequired: (entity: string) => tError("validation.id_required", { entity }),
      idsRequired: (entity: string) => tError("validation.ids_required", { entity }),
      fieldRequired: (field: string) => tError("validation.field_required", { field }),
      fieldsRequired: (fields: string) => tError("validation.fields_required", { fields }),
      invalidValue: (field: string) => tError("validation.invalid_value", { field }),
      invalidFormat: (field: string) => tError("validation.invalid_format", { field }),
      invalidStatus: (entity: string, status: string) =>
        tError("validation.invalid_status", { entity, status }),
      cannotModifySignedAttendance: () => tError("validation.cannot_modify_signed_attendance"),
      lessonCompletedOrCancelled: (status: string) =>
        tError("validation.lesson_completed_or_cancelled", { status }),
      cannotSignBeforeLessonStart: () => tError("validation.cannot_sign_before_lesson_start"),
      cannotDeleteLessonWithSignatures: (count: number) =>
        tError("validation.cannot_delete_lesson_with_signatures", { count }),
      cannotCancelLessonWithSignatures: (count: number) =>
        tError("validation.cannot_cancel_lesson_with_signatures", { count }),
      cannotRemoveSignedStudent: () => tError("validation.cannot_remove_signed_student"),
      lessonOutsideCourseDates: (courseStart: string, courseEnd: string) =>
        tError("validation.lesson_outside_course_dates", { courseStart, courseEnd }),
      cannotRemoveChaptersWithSignatures: (count: number) =>
        tError("validation.cannot_remove_chapters_with_signatures", { count }),
      cannotAddStudentsWithSignatures: (count: number) =>
        tError("validation.cannot_add_students_with_signatures", { count }),
      cannotChangeInstructorWithSignatures: (count: number) =>
        tError("validation.cannot_change_instructor_with_signatures", { count }),
      cannotChangeDatetimeWithSignatures: (count: number) =>
        tError("validation.cannot_change_datetime_with_signatures", { count }),
      cannotDeleteCourseWithSignatures: (count: number) =>
        tError("validation.cannot_delete_course_with_signatures", { count }),
      cannotDeleteCompletedCourse: () => tError("validation.cannot_delete_completed_course"),
      cannotDeleteCourseWithProgress: (count: number) =>
        tError("validation.cannot_delete_course_with_progress", { count }),
      lessonsOutsideNewCourseDates: (count: number, start: string, end: string) =>
        tError("validation.lessons_outside_new_course_dates", { count, start, end }),
      cannotRemoveClassWithLessonChapters: (className: string, count: number) =>
        tError("validation.cannot_remove_class_with_lesson_chapters", { className, count }),
      cannotRemoveStudentWithProgress: (studentName: string, count: number) =>
        tError("validation.cannot_remove_student_with_progress", { studentName, count }),
      cannotRemoveStudentWithSignatures: (studentName: string, count: number) =>
        tError("validation.cannot_remove_student_with_signatures", { studentName, count }),
      cannotDeleteInstructorWithFutureLessons: (count: number) =>
        tError("validation.cannot_delete_instructor_with_future_lessons", { count }),
      cannotDeleteInstructorWithSignatures: (count: number) =>
        tError("validation.cannot_delete_instructor_with_signatures", { count }),
      cannotCompleteCourseWithPendingAttendances: (count: number) =>
        tError("validation.cannot_complete_course_with_pending_attendances", { count }),
      recordNotFound: (entity: string) => tError("validation.record_not_found", { entity }),
      recordsNotFound: (entities: string) => tError("validation.records_not_found", { entities }),
      invalidIds: (entity: string, ids: string) =>
        tError("validation.invalid_ids", { entity, ids }),
      alreadyExists: (entity: string) => tError("validation.already_exists", { entity }),
      notFound: (entity: string) => tError("validation.not_found", { entity }),
      emailAlreadyInUse: () => tError("validation.email_already_in_use"),
      emailInvalidFormat: () => tError("validation.email_invalid_format"),
      emailDisposable: () => tError("validation.email_disposable"),
      emailUndeliverable: () => tError("validation.email_undeliverable"),
      emailValidationWarning: (reason: string) =>
        tError("validation.email_validation_warning", { reason }),
      // Success messages
      emailAvailable: () => tSuccess("validation.email_available"),
      emailValid: () => tSuccess("validation.email_valid"),
      emailAvailableBasic: () => tSuccess("validation.email_available_basic"),
    },

    // General service errors
    general: {
      databaseError: () => tError("general.database_error"),
      recordCreationFailed: () => tError("general.record_creation_failed"),
      recordUpdateFailed: () => tError("general.record_update_failed"),
      recordDeletionFailed: () => tError("general.record_deletion_failed"),
      operationFailed: () => tError("general.operation_failed"),
      internalServerError: () => tError("general.internal_server_error"),
      resourceNotFound: () => tError("general.resource_not_found"),
      noIdProvided: () => tError("general.no_id_provided"),
      noDataProvided: () => tError("general.no_data_provided"),
      prismaError: () => tError("general.prisma_error"),
    },

    // Admin service errors
    admin: {
      invalidDaysParameter: () => tError("admin.invalid_days_parameter"),
    },

    // Role service errors
    role: {
      accountIdRequired: () => tError("role.account_id_required"),
      accountIdAndRoleIdRequired: () => tError("role.account_id_and_role_id_required"),
      roleNameRequired: () => tError("role.role_name_required"),
    },

    // Document service errors
    document: {
      templateCreationFailed: () => tError("document.template_creation_failed"),
      templateUpdateFailed: () => tError("document.template_update_failed"),
      templateDeletionFailed: () => tError("document.template_deletion_failed"),
      templateDisableFailed: () => tError("document.template_disable_failed"),
      templateReactivateFailed: () => tError("document.template_reactivate_failed"),
      templatePreviewFailed: () => tError("document.template_preview_failed"),
      templateNotActiveForPreview: () => tError("document.template_not_active_for_preview"),
      templateNoActiveVersion: () => tError("document.template_no_active_version"),
      templateAlreadyDisabled: () => tError("document.template_already_disabled"),
      templateAlreadyActive: () => tError("document.template_already_active"),
      templateArchivedCannotReactivate: () =>
        tError("document.template_archived_cannot_reactivate"),
      templateNotFound: () => tError("document.template_not_found"),
      templateHasActiveDocuments: () => tError("document.template_has_active_documents"),
      noActiveTemplateVersion: () => tError("document.no_active_template_version"),
      generationFailed: () => tError("document.generation_failed"),
      signingFailed: () => tError("document.signing_failed"),
      documentNotFound: () => tError("document.document_not_found"),
      studentNotFound: () => tError("document.student_not_found"),
      studentBranchNotFound: () => tError("document.student_branch_not_found"),
      studentBranchDeleted: () => tError("document.student_branch_deleted"),
      activeDocumentExists: () => tError("document.active_document_exists"),
      mustBeGeneratedToSign: () => tError("document.must_be_generated_to_sign"),
      noPdfFile: () => tError("document.no_pdf_file"),
      downloadUrlFailed: () => tError("document.download_url_failed"),
      autoGenerationFailed: () => tError("document.auto_generation_failed"),
      signatureFileRequired: () => tError("document.signature_file_required"),
      documentTypeNotConfigured: (documentType: string) =>
        tError("document.document_type_not_configured", { documentType }),
      contractIdRequired: () => tError("document.contract_id_required"),
      noPriceListConfigured: () => tError("document.no_price_list_configured"),
      pricingNotConfigured: (entryType: string, licenseClass: string) =>
        tError("document.pricing_not_configured", { entryType, licenseClass }),
      autoGeneratedNote: () => tSuccess("document.auto_generated_note"),
      // Success messages
      templateCreated: () => tSuccess("document.template_created"),
      templateUpdated: () => tSuccess("document.template_updated"),
      templateDeleted: () => tSuccess("document.template_deleted"),
      templateDisabled: () => tSuccess("document.template_disabled"),
      templateReactivated: () => tSuccess("document.template_reactivated"),
      templatePreviewGenerated: () => tSuccess("document.template_preview_generated"),
      generated: () => tSuccess("document.generated"),
      signed: () => tSuccess("document.signed"),
      autoGenerated: () => tSuccess("document.auto_generated"),
    },

    // Instructor service messages
    instructor: {
      studentsAssigned: (count: number) => tSuccess("instructor.students_assigned", { count }),
      studentUnassigned: () => tSuccess("instructor.student_unassigned"),
      vehiclesAssigned: (count: number) => tSuccess("instructor.vehicles_assigned", { count }),
      vehicleUnassigned: () => tSuccess("instructor.vehicle_unassigned"),
    },

    // License validation service messages
    license: {
      classNotFound: () => tError("license.class_not_found"),
      noAgeRestrictions: () => tError("license.no_age_restrictions"),
      ageRequirementNotMet: (minAge: number, studentAge: number) =>
        tError("license.age_requirement_not_met", { minAge, studentAge }),
      examAgeNotMet: (minAge: number, studentAge: number) =>
        tError("license.exam_age_not_met", { minAge, studentAge }),
      noPrerequisitesRequired: () => tError("license.no_prerequisites_required"),
      missingPrerequisites: (classes: string) =>
        tError("license.missing_prerequisites", { classes }),
      holdingPeriodNotMet: (className: string, minMonths: number, currentMonths: number) =>
        tError("license.holding_period_not_met", { className, minMonths, currentMonths }),
      missingOrExpiredDocuments: (documents: string) =>
        tError("license.missing_or_expired_documents", { documents }),
      pendingLicenseVerification: (classes: string) =>
        tError("license.pending_license_verification", { classes }),
      rejectedLicenseVerification: (classes: string) =>
        tError("license.rejected_license_verification", { classes }),
      bf17Eligible: () => tError("license.bf17_eligible"),
      trainingCreditsApply: (creditInfo: string) =>
        tError("license.training_credits_apply", { creditInfo }),
      canStartTraining: (className: string) =>
        tSuccess("license.can_start_training", { className }),
      cannotStartTraining: (className: string) =>
        tError("license.cannot_start_training", { className }),
      prerequisiteCheckSkipped: (message: string) =>
        tError("license.prerequisite_check_skipped", { message }),
      // Exam eligibility errors
      duplicateExamBooking: (examType: string, className: string, date: string) =>
        tError("license.duplicate_exam_booking", { examType, className, date }),
      examAlreadyPassed: (examType: string, className: string, date: string) =>
        tError("license.exam_already_passed", { examType, className, date }),
      noLicenseApplication: () => tError("license.no_license_application"),
      applicationNotApproved: (status: string) =>
        tError("license.application_not_approved", { status }),
      applicationExpired: (date: string) => tError("license.application_expired", { date }),
      studentNotEnrolled: () => tError("license.student_not_enrolled"),
      trainingNotCompleted: (details: string) =>
        tError("license.training_not_completed", { details }),
      theoryExamRequired: () => tError("license.theory_exam_required"),
      documentsNotSigned: (documents: string) =>
        tError("license.documents_not_signed", { documents }),
      studentNotFound: () => tError("license.student_not_found"),
    },

    // Custom error (fallback for specific cases)
    custom: (key: string, options?: any) => tError(key, options),
  };
}

/**
 * Default service messages (English)
 */
export const serviceMessages = createServiceMessages("en");
