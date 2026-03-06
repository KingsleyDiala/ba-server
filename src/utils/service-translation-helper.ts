import {
  translateError,
  translateSuccess,
  TranslationOptions,
  DEFAULT_LANGUAGE,
} from "./translate.js";

/**
 * Service Translation Helper
 *
 * Provides pre-built translation message factories for backend services.
 * Unlike the response helper (which extracts language from requests),
 * this helper is used in services that don't have access to request context.
 *
 * @example
 * ```typescript
 * const sm = createServiceMessages(student.language || "de");
 * throw new BadRequestError(sm.validation.notFound("Student"));
 * ```
 */

// =============================================================================
// Types
// =============================================================================

/** Service messages factory return type */
export type ServiceMessages = ReturnType<typeof createServiceMessages>;

// =============================================================================
// Service Messages Factory
// =============================================================================

/**
 * Create pre-built service messages for a specific language
 *
 * Provides a structured object with all common error and success messages
 * organized by domain, designed for use in service layer code.
 *
 * @param language - Language code (defaults to English)
 * @returns Object with categorized message functions
 */
export function createServiceMessages(language: string = DEFAULT_LANGUAGE) {
  const tError = (key: string, options?: TranslationOptions) =>
    translateError(key, language, options);
  const tSuccess = (key: string, options?: TranslationOptions) =>
    translateSuccess(key, language, options);

  return {
    // =========================================================================
    // Server/General Errors
    // =========================================================================
    server: {
      internalError: () => tError("server.internal_error"),
      notFound: () => tError("server.not_found"),
      unauthorized: () => tError("server.unauthorized"),
      forbidden: () => tError("server.forbidden"),
      badRequest: () => tError("server.bad_request"),
      conflict: () => tError("server.conflict"),
    },

    // =========================================================================
    // Authentication Service Errors
    // =========================================================================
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
      // Student onboarding
      accountAlreadyExists: () => tError("auth.account_already_exists"),
      invalidVerificationToken: () => tError("auth.invalid_verification_token"),
      emailAlreadyVerified: () => tError("auth.email_already_verified"),
      invalidSetupToken: () => tError("auth.invalid_setup_token"),
      passwordAlreadySet: () => tError("auth.password_already_set"),
    },

    // =========================================================================
    // Database Service Errors
    // =========================================================================
    database: {
      connectionFailed: () => tError("database.connection_failed"),
      queryFailed: () => tError("database.query_failed"),
      transactionFailed: () => tError("database.transaction_failed"),
      recordNotFound: () => tError("database.record_not_found"),
    },

    // =========================================================================
    // File Service Errors
    // =========================================================================
    file: {
      uploadFailed: () => tError("file.upload_failed"),
      fileTooLarge: () => tError("file.file_too_large"),
      invalidFileType: () => tError("file.invalid_file_type"),
      mimeTypeMismatch: () => tError("file.mime_type_mismatch"),
      fileNotFound: () => tError("file.file_not_found"),
      noFileUploaded: () => tError("file.no_file_uploaded"),
      noFilesProvided: () => tError("file.no_files_provided"),
      noFileIdProvided: () => tError("file.no_file_id_provided"),
    },

    // =========================================================================
    // Validation Service Errors
    // =========================================================================
    validation: {
      // Field requirements
      idRequired: (entity: string) => tError("validation.id_required", { entity }),
      idsRequired: (entity: string) => tError("validation.ids_required", { entity }),
      fieldRequired: (field: string) => tError("validation.field_required", { field }),
      fieldsRequired: (fields: string) => tError("validation.fields_required", { fields }),
      invalidValue: (field: string) => tError("validation.invalid_value", { field }),
      invalidFormat: (field: string) => tError("validation.invalid_format", { field }),
      invalidStatus: (entity: string, status: string) =>
        tError("validation.invalid_status", { entity, status }),

      // Attendance validation
      cannotModifySignedAttendance: () => tError("validation.cannot_modify_signed_attendance"),
      lessonCompletedOrCancelled: (status: string) =>
        tError("validation.lesson_completed_or_cancelled", { status }),
      cannotSignBeforeLessonStart: () => tError("validation.cannot_sign_before_lesson_start"),

      // Lesson deletion/modification constraints
      cannotDeleteLessonWithSignatures: (count: number) =>
        tError("validation.cannot_delete_lesson_with_signatures", { count }),
      cannotCancelLessonWithSignatures: (count: number) =>
        tError("validation.cannot_cancel_lesson_with_signatures", { count }),
      cannotRemoveSignedStudent: () => tError("validation.cannot_remove_signed_student"),
      lessonOutsideCourseDates: (courseStart: string, courseEnd: string) =>
        tError("validation.lesson_outside_course_dates", { courseStart, courseEnd }),

      // Chapter/Student modification constraints
      cannotRemoveChaptersWithSignatures: (count: number) =>
        tError("validation.cannot_remove_chapters_with_signatures", { count }),
      cannotAddStudentsWithSignatures: (count: number) =>
        tError("validation.cannot_add_students_with_signatures", { count }),
      cannotChangeInstructorWithSignatures: (count: number) =>
        tError("validation.cannot_change_instructor_with_signatures", { count }),
      cannotChangeDatetimeWithSignatures: (count: number) =>
        tError("validation.cannot_change_datetime_with_signatures", { count }),

      // Course constraints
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

      // Instructor constraints
      cannotDeleteInstructorWithFutureLessons: (count: number) =>
        tError("validation.cannot_delete_instructor_with_future_lessons", { count }),
      cannotDeleteInstructorWithSignatures: (count: number) =>
        tError("validation.cannot_delete_instructor_with_signatures", { count }),
      cannotDeleteInstructorWithActiveStudents: (count: number) =>
        tError("validation.cannot_delete_instructor_with_active_students", { count }),
      cannotDeleteInstructorWithFutureAppointments: (count: number) =>
        tError("validation.cannot_delete_instructor_with_future_appointments", { count }),
      cannotDeleteInstructorWithPendingRequests: (count: number) =>
        tError("validation.cannot_delete_instructor_with_pending_requests", { count }),
      cannotDeleteInstructorWithPendingTransfers: (count: number) =>
        tError("validation.cannot_delete_instructor_with_pending_transfers", { count }),
      cannotArchiveInstructorWithFutureLessons: (count: number) =>
        tError("validation.cannot_archive_instructor_with_future_lessons", { count }),
      cannotArchiveInstructorWithFutureAppointments: (count: number) =>
        tError("validation.cannot_archive_instructor_with_future_appointments", { count }),
      cannotArchiveInstructorWithPendingRequests: (count: number) =>
        tError("validation.cannot_archive_instructor_with_pending_requests", { count }),

      // Student constraints
      cannotDeleteStudentWithUnpaidInvoices: (count: number) =>
        tError("validation.cannot_delete_student_with_unpaid_invoices", { count }),
      cannotDeleteStudentWithFutureAppointments: (count: number) =>
        tError("validation.cannot_delete_student_with_future_appointments", { count }),
      cannotDeleteStudentWithSignedAttendances: (count: number) =>
        tError("validation.cannot_delete_student_with_signed_attendances", { count }),
      cannotDeleteStudentWithPendingRequests: (count: number) =>
        tError("validation.cannot_delete_student_with_pending_requests", { count }),
      cannotArchiveStudentWithUnpaidInvoices: (count: number) =>
        tError("validation.cannot_archive_student_with_unpaid_invoices", { count }),
      cannotArchiveStudentWithFutureAppointments: (count: number) =>
        tError("validation.cannot_archive_student_with_future_appointments", { count }),

      // Vehicle constraints
      cannotDeleteVehicleWithFutureAppointments: (count: number) =>
        tError("validation.cannot_delete_vehicle_with_future_appointments", { count }),
      cannotDeleteVehicleWithPendingRequests: (count: number) =>
        tError("validation.cannot_delete_vehicle_with_pending_requests", { count }),
      cannotArchiveVehicleWithFutureAppointments: (count: number) =>
        tError("validation.cannot_archive_vehicle_with_future_appointments", { count }),
      licensePlateAlreadyExists: () => tError("validation.license_plate_already_exists"),

      // Benefactor constraints
      cannotDeleteBenefactorWithUnpaidInvoices: (count: number) =>
        tError("validation.cannot_delete_benefactor_with_unpaid_invoices", { count }),
      cannotDeleteBenefactorWithActiveStudents: (count: number) =>
        tError("validation.cannot_delete_benefactor_with_active_students", { count }),
      cannotDeleteBenefactorWithOutstandingBalance: (amount: string) =>
        tError("validation.cannot_delete_benefactor_with_outstanding_balance", { amount }),
      cannotArchiveBenefactorWithUnpaidInvoices: (count: number) =>
        tError("validation.cannot_archive_benefactor_with_unpaid_invoices", { count }),
      cannotArchiveBenefactorWithOutstandingBalance: (amount: string) =>
        tError("validation.cannot_archive_benefactor_with_outstanding_balance", { amount }),

      cannotCompleteCourseWithPendingAttendances: (count: number) =>
        tError("validation.cannot_complete_course_with_pending_attendances", { count }),
      invalidStatusTransition: (from: string, to: string) =>
        tError("validation.invalid_status_transition", { from, to }),

      // Record lookup
      recordNotFound: (entity: string) => tError("validation.record_not_found", { entity }),
      recordsNotFound: (entities: string) => tError("validation.records_not_found", { entities }),
      invalidIds: (entity: string, ids: string) =>
        tError("validation.invalid_ids", { entity, ids }),
      alreadyExists: (entity: string) => tError("validation.already_exists", { entity }),
      notFound: (entity: string) => tError("validation.not_found", { entity }),

      // Email validation
      emailAlreadyInUse: () => tError("validation.email_already_in_use"),
      emailInvalidFormat: () => tError("validation.email_invalid_format"),
      emailDisposable: () => tError("validation.email_disposable"),
      emailUndeliverable: () => tError("validation.email_undeliverable"),
      emailValidationWarning: (reason: string) =>
        tError("validation.email_validation_warning", { reason }),

      // Email validation success
      emailAvailable: () => tSuccess("validation.email_available"),
      emailValid: () => tSuccess("validation.email_valid"),
      emailAvailableBasic: () => tSuccess("validation.email_available_basic"),
    },

    // =========================================================================
    // General Service Errors
    // =========================================================================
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

    // =========================================================================
    // Admin Service Errors
    // =========================================================================
    admin: {
      invalidDaysParameter: () => tError("admin.invalid_days_parameter"),
    },

    // =========================================================================
    // Role Service Errors
    // =========================================================================
    role: {
      accountIdRequired: () => tError("role.account_id_required"),
      accountIdAndRoleIdRequired: () => tError("role.account_id_and_role_id_required"),
      roleNameRequired: () => tError("role.role_name_required"),
      notFound: () => tError("role.not_found"),
      userNotFound: () => tError("role.user_not_found"),
      userNoEmail: () => tError("role.user_no_email"),
      accountBelongsToAnotherUser: () => tError("role.account_belongs_to_another_user"),
      systemRoleProtected: () => tError("role.system_role_protected"),
      nameExists: () => tError("role.name_exists"),
      hasUsers: () => tError("role.has_users"),
      somePermissionsNotFound: () => tError("role.some_permissions_not_found"),
      onlySuperAdminCanEditSystemRoles: () => tError("role.only_super_admin_can_edit_system_roles"),
      systemRolesCannotBeDeleted: () => tError("role.system_roles_cannot_be_deleted"),
      cannotDeleteOwnAccount: () => tError("role.cannot_delete_own_account"),
      cannotDeleteSuperAdmin: () => tError("role.cannot_delete_super_admin"),
      cannotAssignSuperAdmin: () => tError("role.cannot_assign_super_admin"),
      cannotRemoveOwnRole: () => tError("role.cannot_remove_own_role"),
      cannotRemoveSuperAdminRole: () => tError("role.cannot_remove_super_admin_role"),
      lastSuperAdmin: () => tError("role.last_super_admin"),
      cannotModifyHigherRole: () => tError("role.cannot_modify_higher_role"),
    },

    // =========================================================================
    // Two-Factor Authentication Errors
    // =========================================================================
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

    // =========================================================================
    // Document Service Messages
    // =========================================================================
    document: {
      // Template errors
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

      // Document errors
      generationFailed: () => tError("document.generation_failed"),
      signingFailed: () => tError("document.signing_failed"),
      documentNotFound: () => tError("document.document_not_found"),
      studentNotFound: () => tError("document.student_not_found"),
      studentBranchNotFound: () => tError("document.student_branch_not_found"),
      studentBranchDeleted: () => tError("document.student_branch_deleted"),
      activeDocumentExists: () => tError("document.active_document_exists"),
      mustBeGeneratedToSign: () => tError("document.must_be_generated_to_sign"),
      noPdfFile: () => tError("document.no_pdf_file"),
      noPdfToSign: () => tError("document.no_pdf_to_sign"),
      instructorSignatureNotSupported: () => tError("document.instructor_signature_not_supported"),
      drivingSchoolSignatureAutoEmbedded: () =>
        tError("document.driving_school_signature_auto_embedded"),
      invalidSignatureType: () => tError("document.invalid_signature_type"),
      drivingSchoolSignatureNotConfigured: () =>
        tError("document.driving_school_signature_not_configured"),
      identityConfirmationRequired: () => tError("document.identity_confirmation_required"),
      signerNameRequired: () => tError("document.signer_name_required"),
      alreadySignedWithType: () => tError("document.already_signed_with_type"),
      noSignaturePlaceholder: (signatureType: string) =>
        tError("document.no_signature_placeholder", { signatureType }),
      downloadUrlFailed: () => tError("document.download_url_failed"),
      autoGenerationFailed: () => tError("document.auto_generation_failed"),
      signatureFileRequired: () => tError("document.signature_file_required"),
      documentTypeNotConfigured: (documentType: string) =>
        tError("document.document_type_not_configured", { documentType }),
      contractIdRequired: () => tError("document.contract_id_required"),
      noPriceListConfigured: () => tError("document.no_price_list_configured"),
      pricingNotConfigured: (entryType: string, licenseClass: string) =>
        tError("document.pricing_not_configured", { entryType, licenseClass }),

      // Document success messages
      autoGeneratedNote: () => tSuccess("document.auto_generated_note"),
      templateCreated: () => tSuccess("document.template_created"),
      templateUpdated: () => tSuccess("document.template_updated"),
      templateDeleted: () => tSuccess("document.template_deleted"),
      templateDisabled: () => tSuccess("document.template_disabled"),
      templateReactivated: () => tSuccess("document.template_reactivated"),
      templatePreviewGenerated: () => tSuccess("document.template_preview_generated"),
      generated: () => tSuccess("document.generated"),
      signed: () => tSuccess("document.signed"),
      autoGenerated: () => tSuccess("document.auto_generated"),

      // Bulk operation errors
      bulkStatusUpdateFailed: () => tError("document.bulk_status_update_failed"),
      bulkAssignBranchesFailed: () => tError("document.bulk_assign_branches_failed"),
      bulkNoTemplatesProvided: () => tError("document.bulk_no_templates_provided"),
      bulkNoValidTemplatesFound: () => tError("document.bulk_no_valid_templates_found"),
      bulkNoBranchesProvided: () => tError("document.bulk_no_branches_provided"),
      bulkInvalidStatus: () => tError("document.bulk_invalid_status"),

      // Bulk operation success messages
      bulkStatusUpdated: (count: number) => tSuccess("document.bulk_status_updated", { count }),
      bulkBranchesAssigned: (count: number) =>
        tSuccess("document.bulk_branches_assigned", { count }),

      // Document sign session errors
      sessionAlreadyUsed: () => tError("document.sessionAlreadyUsed"),
      sessionInvalidated: () => tError("document.sessionInvalidated"),
    },

    // =========================================================================
    // Instructor Service Messages
    // =========================================================================
    instructor: {
      studentsAssigned: (count: number) => tSuccess("instructor.students_assigned", { count }),
      studentUnassigned: () => tSuccess("instructor.student_unassigned"),
      vehiclesAssigned: (count: number) => tSuccess("instructor.vehicles_assigned", { count }),
      vehicleUnassigned: () => tSuccess("instructor.vehicle_unassigned"),
    },

    // =========================================================================
    // Booking Service Messages
    // =========================================================================
    booking: {
      /** Translate a lesson type code to human-readable text */
      translateLessonType: (lessonType: string) =>
        tError(`booking.lesson_types.${lessonType}`) || lessonType,
      theoryOnlyDay: () => tError("booking.theory_only_day"),
      vehicleUnavailableDay: () => tError("booking.vehicle_unavailable_day"),
      /** Lesson type blocked - pass already translated lesson type */
      lessonTypeBlocked: (translatedLessonType: string) =>
        tError("booking.lesson_type_blocked", { lessonType: translatedLessonType }),
      vehicleRequired: (translatedLessonType: string) =>
        tError("booking.vehicle_required", { lessonType: translatedLessonType }),
      vehicleNotOwned: () => tError("booking.vehicle_not_owned"),
      vehicleAlreadyBooked: () => tError("booking.vehicle_already_booked"),
      instructorConflict: () => tError("booking.instructor_conflict"),
      studentConflict: () => tError("booking.student_conflict"),
      conflictError: () => tError("booking.conflict_error"),
      studentHasConflict: (params: { date: string; time: string }) =>
        tError("booking.student_has_conflict", params),
      studentHasPendingRequest: (params: { date: string; time: string }) =>
        tError("booking.student_has_pending_request", params),

      // Reschedule request messages
      appointmentNotFound: () => tError("booking.appointment_not_found"),
      cannotRescheduleStatus: (status: string) =>
        tError("booking.cannot_reschedule_status", { status }),
      cannotRescheduleToPast: () => tError("booking.cannot_reschedule_to_past"),
      appointmentAlreadyStarted: () => tError("booking.appointment_already_started"),
      rescheduleRequestExists: () => tError("booking.reschedule_request_exists"),
      rescheduleNotFound: () => tError("booking.reschedule_not_found"),
      rescheduleExpired: () => tError("booking.reschedule_expired"),
      originalAppointmentNotFound: () => tError("booking.original_appointment_not_found"),

      // Appointment action messages
      cannotStartTooEarly: (minutes: number) =>
        tError("appointment.cannot_start_too_early", { minutes }),
      cannotStartNotPlanned: (status: string) =>
        tError("appointment.cannot_start_not_planned", { status }),
      lessonStarted: () => tSuccess("appointment.lesson_started"),
      cannotCompleteTooEarly: (minutes: number) =>
        tError("appointment.cannot_complete_too_early", { minutes }),
      cannotCompleteNotInProgress: (status: string) =>
        tError("appointment.cannot_complete_not_in_progress", { status }),
      lessonCompleted: () => tSuccess("appointment.lesson_completed"),
      cannotMarkNoShowNotInProgress: (status: string) =>
        tError("appointment.cannot_mark_no_show_not_in_progress", { status }),
      studentMarkedNoShow: () => tSuccess("appointment.student_marked_no_show"),
      cannotCancelStatus: (status: string) =>
        tError("appointment.cannot_cancel_status", { status }),
      cannotCancelPastAppointment: () => tError("appointment.cannot_cancel_past"),
      lateCancellationWarning: (feePercent: number) =>
        tError("appointment.late_cancellation_warning", { feePercent }),
      appointmentCancelled: () => tSuccess("appointment.cancelled"),
      appointmentCancelledWithFee: (feePercent: number) =>
        tSuccess("appointment.cancelled_with_fee", { feePercent }),
      documentsNotSigned: (documents: string) =>
        tError("appointment.documents_not_signed", { documents }),
    },

    // =========================================================================
    // License Validation Service Messages
    // =========================================================================
    license: {
      // Class validation
      classNotFound: () => tError("license.class_not_found"),
      noAgeRestrictions: () => tError("license.no_age_restrictions"),
      ageRequirementNotMet: (minAge: number, studentAge: number) =>
        tError("license.age_requirement_not_met", { minAge, studentAge }),
      examAgeNotMet: (minAge: number, studentAge: number) =>
        tError("license.exam_age_not_met", { minAge, studentAge }),

      // Prerequisites
      noPrerequisitesRequired: () => tError("license.no_prerequisites_required"),
      missingPrerequisites: (classes: string) =>
        tError("license.missing_prerequisites", { classes }),
      holdingPeriodNotMet: (className: string, minMonths: number, currentMonths: number) =>
        tError("license.holding_period_not_met", { className, minMonths, currentMonths }),

      // Documents
      missingOrExpiredDocuments: (documents: string) =>
        tError("license.missing_or_expired_documents", { documents }),

      // Verification status
      pendingLicenseVerification: (classes: string) =>
        tError("license.pending_license_verification", { classes }),
      rejectedLicenseVerification: (classes: string) =>
        tError("license.rejected_license_verification", { classes }),

      // Special cases
      bf17Eligible: () => tError("license.bf17_eligible"),
      trainingCreditsApply: (creditInfo: string) =>
        tError("license.training_credits_apply", { creditInfo }),
      canStartTraining: (className: string) =>
        tSuccess("license.can_start_training", { className }),
      cannotStartTraining: (className: string) =>
        tError("license.cannot_start_training", { className }),
      prerequisiteCheckSkipped: (message: string) =>
        tError("license.prerequisite_check_skipped", { message }),

      // Exam eligibility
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

    // =========================================================================
    // Student Service Messages
    // =========================================================================
    student: {
      notFound: () => tError("student.not_found"),
      hasBookingRestriction: () => tError("student.has_booking_restriction"),
      noBranchAssigned: () => tError("student.no_branch_assigned"),
    },

    // =========================================================================
    // Benefactor Service Messages
    // =========================================================================
    benefactor: {
      notFound: () => tError("benefactor.not_found"),
      creditLimitExceeded: (params: {
        name: string;
        limit: string;
        current: string;
        charge: string;
      }) => tError("validation.benefactor_credit_limit_exceeded", params),
    },

    // =========================================================================
    // Cost Estimate Service Messages
    // =========================================================================
    costEstimate: {
      notFound: () => tError("costEstimate.not_found"),
      cannotUpdateSent: () => tError("costEstimate.cannot_update_sent"),
      onlyDraftCanBeEdited: () => tError("costEstimate.only_draft_can_be_edited"),
      classNotFound: () => tError("costEstimate.class_not_found"),
      priceListNotFound: () => tError("costEstimate.price_list_not_found"),
      studentNotFound: () => tError("costEstimate.student_not_found"),
      pdfNotGenerated: () => tError("costEstimate.pdf_not_generated"),
      emailRequired: () => tError("costEstimate.email_required"),
    },

    // =========================================================================
    // Bulk Regeneration Service Messages
    // =========================================================================
    bulkRegeneration: {
      templateNotFound: () => tError("bulkRegeneration.template_not_found"),
      jobNotFound: () => tError("bulkRegeneration.job_not_found"),
      noStudentsMatch: () => tError("bulkRegeneration.no_students_match"),
      jobAlreadyCompleted: () => tError("bulkRegeneration.job_already_completed"),
      jobAlreadyCancelled: () => tError("bulkRegeneration.job_already_cancelled"),
      cannotCancelJob: () => tError("bulkRegeneration.cannot_cancel_job"),
      invalidDocumentFilters: () => tError("bulkRegeneration.invalid_document_filters"),
    },

    // =========================================================================
    // Branch Service Messages
    // =========================================================================
    branch: {
      notFound: () => tError("branch.not_found"),
    },

    // =========================================================================
    // Appointment Service Messages
    // =========================================================================
    appointment: {
      notFound: () => tError("appointment.not_found"),
    },

    // =========================================================================
    // Lesson Service Messages
    // =========================================================================
    lesson: {
      notFound: () => tError("lesson.not_found"),
    },

    // =========================================================================
    // Excuse Letter Service Messages
    // =========================================================================
    excuseLetter: {
      studentNotInLesson: () => tError("excuseLetter.student_not_in_lesson"),
      invalidAppointmentType: () => tError("excuseLetter.invalid_appointment_type"),
      generationFailed: () => tError("excuseLetter.generation_failed"),
      generated: () => tSuccess("excuseLetter.generated"),
    },

    // =========================================================================
    // Payment Collection Service Messages
    // =========================================================================
    payment: {
      // Errors
      notFound: () => tError("payment.not_found"),
      belowMinimum: (minAmount: string) => tError("payment.below_minimum", { minAmount }),
      advancePaymentsNotAllowed: () => tError("payment.advance_payments_not_allowed"),
      alreadyVoided: () => tError("payment.already_voided"),
      overdueMinimumNotMet: (minPercent: number, minAmount: string) =>
        tError("payment.overdue_minimum_not_met", { minPercent, minAmount }),
      insufficientCredit: (available: string, requested: string) =>
        tError("payment.insufficient_credit", { available, requested }),
      invoiceNotFound: (invoiceId: string) => tError("payment.invoice_not_found", { invoiceId }),
      invoiceAlreadyPaid: (invoiceNumber: string) =>
        tError("payment.invoice_already_paid", { invoiceNumber }),
      invoiceVoided: (invoiceNumber: string) => tError("payment.invoice_voided", { invoiceNumber }),
      payerMismatch: () => tError("payment.payer_mismatch"),
      noPaymentMethod: () => tError("payment.no_payment_method"),
      amountMismatch: () => tError("payment.amount_mismatch"),

      // Success
      recorded: () => tSuccess("payment.recorded"),
      voided: () => tSuccess("payment.voided"),
      creditApplied: (amount: string) => tSuccess("payment.credit_applied", { amount }),
      overpaymentCredited: (amount: string) => tSuccess("payment.overpayment_credited", { amount }),
    },

    // =========================================================================
    // Custom Translation (Fallback)
    // =========================================================================

    /**
     * Translate a custom error key
     * Use this for specific cases not covered by the structured messages
     */
    custom: (key: string, options?: TranslationOptions) => tError(key, options),

    /**
     * Translate a custom success key
     */
    customSuccess: (key: string, options?: TranslationOptions) => tSuccess(key, options),
  };
}

// =============================================================================
// Default Instance
// =============================================================================

/**
 * Default service messages instance (English)
 *
 * Use this when you don't have access to a specific language preference.
 * For user-facing messages, prefer creating a new instance with the user's language.
 */
export const serviceMessages = createServiceMessages(DEFAULT_LANGUAGE);
