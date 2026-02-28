import { Request } from "express";
import { translateValidation, getLanguageFromRequest } from "./translate.js";

/**
 * Helper to create translated validation messages
 */
export function createValidationTranslator(req?: Request) {
  const language = req ? getLanguageFromRequest(req) : "en";

  return {
    language,
    t: (key: string, options?: any) => translateValidation(key, language, options),
  };
}

/**
 * Helper function to get translated validation messages for Zod schemas
 */
export function getValidationMessage(key: string, options?: any, language: string = "en") {
  return translateValidation(key, language, options);
}

/**
 * Create validation messages object for a specific language
 */
export function createValidationMessages(language: string = "en") {
  const t = (key: string, options?: any) => translateValidation(key, language, options);

  return {
    // Email messages
    email: {
      required: () => t("email.required"),
      invalid: () => t("email.invalid"),
      mustBeValid: () => t("email.must_be_valid"),
      altEmailMustBeValid: () => t("email.alt_email_must_be_valid"),
    },

    // Password messages
    password: {
      required: () => t("password.required"),
      minLength: (min: number) => t("password.min_length", { min }),
      maxLength: (max: number) => t("password.max_length", { max }),
      weak: () => t("password.weak"),
      mismatch: () => t("password.mismatch"),
      currentRequired: () => t("password.current_required"),
      confirmRequired: () => t("password.confirm_required"),
      confirmMismatch: () => t("password.confirm_mismatch"),
      differentRequired: () => t("password.different_required"),
      currentRequiredForChange: () => t("password.current_required_for_change"),
    },

    // Name messages
    name: {
      firstNameRequired: () => t("name.first_name_required"),
      lastNameRequired: () => t("name.last_name_required"),
      middleNameMax: (max: number) => t("name.middle_name_max", { max }),
      tooShort: (min: number) => t("name.name_too_short", { min }),
      tooLong: (max: number) => t("name.name_too_long", { max }),
      maxLength: (max: number) => t("name.name_max_length", { max }),
    },

    // Phone messages
    phone: {
      required: () => t("phone.required"),
      invalid: () => t("phone.invalid"),
      maxLength: (max: number) => t("phone.max_length", { max }),
    },

    // Date messages
    date: {
      required: () => t("date.required"),
      invalid: () => t("date.invalid"),
      validDateRequired: () => t("date.valid_date_required"),
      isoDateRequired: () => t("date.iso_date_required"),
    },

    // ID messages
    id: {
      required: () => t("id.required"),
      invalidFormat: () => t("id.invalid_format"),
      uuidRequired: () => t("id.uuid_required"),
      entityIdRequired: () => t("id.entity_id_required"),
      studentIdRequired: () => t("id.student_id_required"),
      resourceIdRequired: () => t("id.resource_id_required"),
      orderIdRequired: () => t("id.order_id_required"),
      fileIdRequired: () => t("id.file_id_required"),
      atLeastOneRequired: () => t("id.at_least_one_required"),
      arrayRequired: () => t("id.array_required"),
      maxDeleteLimit: (max: number) => t("id.max_delete_limit", { max }),
    },

    // File messages
    file: {
      nameRequired: () => t("file.name_required"),
      typeRequired: () => t("file.type_required"),
      sizeMustBeNumber: () => t("file.size_must_be_number"),
      invalidType: () => t("file.invalid_type"),
      tooLarge: (max: number) => t("file.too_large", { max }),
      fileTooLarge: (max: string) => t("file.file_too_large", { max }),
      invalidImageType: () => t("file.invalid_image_type"),
      imageTooLarge: (max: number) => t("file.image_too_large", { max }),
      onlyOneImage: () => t("file.only_one_image"),
      invalidFileId: () => t("file.invalid_file_id"),
      signatureRequired: () => t("file.signature_required"),
    },

    // URL messages
    url: {
      invalid: () => t("url.invalid"),
      appUrlInvalid: () => t("url.app_url_invalid"),
    },

    // Entity messages
    entity: {
      invalidType: () => t("entity.invalid_type"),
      typeRequired: () => t("entity.type_required"),
    },

    // Status messages
    status: {
      invalid: () => t("status.invalid"),
      maxLength: (max: number) => t("status.max_length", { max }),
    },

    // Description messages
    description: {
      maxLength: (max: number) => t("description.max_length", { max }),
    },

    // General messages
    general: {
      requiredField: () => t("general.required_field"),
      required: (field?: string) =>
        field ? t("general.required_field") : t("general.required_field"),
      invalidFormat: () => t("general.invalid_format"),
      validationFailed: () => t("general.validation_failed"),
      atLeastOneField: () => t("general.at_least_one_field"),
      maxLength: (max: number) => t("general.max_length", { max }),
      minLength: (min: number) => t("general.min_length", { min }),
      numericRequired: () => t("general.numeric_required"),
      positiveNumber: (_field?: string) => t("general.positive_number"),
    },

    // Student messages
    student: {
      genderMax: (max: number) => t("student.gender_max", { max }),
      birthdayMax: (max: number) => t("student.birthday_max", { max }),
      telephoneMax: (max: number) => t("student.telephone_max", { max }),
      addressMax: (max: number) => t("student.address_max", { max }),
      cityMax: (max: number) => t("student.city_max", { max }),
      postcodeMax: (max: number) => t("student.postcode_max", { max }),
      salutationMax: (max: number) => t("student.salutation_max", { max }),
      issueTypeMax: (max: number) => t("student.issue_type_max", { max }),
      issueTypeInvalid: () => t("student.issue_type_invalid"),
      languageMax: (max: number) => t("student.language_max", { max }),
      citizenshipMax: (max: number) => t("student.citizenship_max", { max }),
      extraPersonalInfoMax: (max: number) => t("student.extra_personal_info_max", { max }),
      extraTrainingInfoMax: (max: number) => t("student.extra_training_info_max", { max }),
      placeOfBirthMax: (max: number) => t("student.place_of_birth_max", { max }),
      returnNumberMax: (max: number) => t("student.return_number_max", { max }),
      testCenterMax: (max: number) => t("student.test_center_max", { max }),
      titleMax: (max: number) => t("student.title_max", { max }),
      countryMax: (max: number) => t("student.country_max", { max }),
      // Registration type-specific validation
      reissuanceSubTypeRequired: () => t("student.reissuance_sub_type_required"),
      sperrfristNotExpired: (date: string) => t("student.sperrfrist_not_expired", { date }),
      mpuRequiredNotCompleted: () => t("student.mpu_required_not_completed"),
      previousSchoolRequired: () => t("student.previous_school_required"),
      upgradeSourceRequired: () => t("student.upgrade_source_required"),
      upgradeHoldingSinceRequired: () => t("student.upgrade_holding_since_required"),
      upgradeSourceNotMotorcycle: () => t("student.upgrade_source_not_motorcycle"),
      keyNumberTypeRequired: () => t("student.key_number_type_required"),
      renewalExpiryRequired: () => t("student.renewal_expiry_required"),
      profQualTypeRequired: () => t("student.prof_qual_type_required"),
      b196AgeRequirement: () => t("student.b196_age_requirement"),
    },

    // Class messages
    class: {
      atLeastOneRequired: () => t("class.at_least_one_required"),
    },

    // Payment messages
    payment: {
      unitRequired: () => t("payment.unit_required"),
      priceRequired: () => t("payment.price_required"),
      driveTypeRequired: () => t("payment.drive_type_required"),
      paymentMethodRequired: () => t("payment.payment_method_required"),
      amountPositive: () => t("payment.amount_positive"),
    },

    // Query messages
    query: {
      pageMustBeNumber: () => t("query.page_must_be_number"),
      limitMustBeNumber: () => t("query.limit_must_be_number"),
      isActiveMustBeBoolean: () => t("query.is_active_must_be_boolean"),
      emailVerifiedMustBeBoolean: () => t("query.email_verified_must_be_boolean"),
    },

    // Token messages
    token: {
      resetTokenRequired: () => t("token.reset_token_required"),
      verificationTokenRequired: () => t("token.verification_token_required"),
    },

    // Attendance messages
    attendance: {
      statusInvalid: (statuses: string) => t("attendance.status_invalid", { statuses }),
      atLeastOneUpdateRequired: () => t("attendance.at_least_one_update_required"),
    },

    // Vehicle messages
    vehicle: {
      purchaseDateAfterRegistration: () => t("vehicle.purchase_date_after_registration"),
      insuranceExpiredActive: () => t("vehicle.insurance_expired_active"),
    },
  };
}
