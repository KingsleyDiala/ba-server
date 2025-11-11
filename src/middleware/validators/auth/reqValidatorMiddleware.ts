import expressAsyncHandler from "express-async-handler";
import { z } from "zod";
import { createValidationMessages } from "../../../utils/validation-translation-helper.js";

// Create auth validation schemas with dynamic translation
function createAuthValidationSchemas(language: string = "en") {
  const vm = createValidationMessages(language);

  // Login schema
  const loginSchema = z.object({
    email: z.string().email(vm.email.invalid()).max(50, vm.general.maxLength(50)),
    password: z.string().min(1, vm.password.required()).max(200, vm.password.maxLength(200)),
  });

  // Signup schema
  const signupSchema = z
    .object({
      first_name: z.string().min(1, vm.name.firstNameRequired()).max(25, vm.name.maxLength(25)),
      last_name: z.string().min(1, vm.name.lastNameRequired()).max(25, vm.name.maxLength(25)),
      email: z.string().email(vm.email.invalid()).max(50, vm.general.maxLength(50)),
      password: z.string().min(8, vm.password.minLength(8)).max(200, vm.password.maxLength(200)),
      confirm_password: z.string().min(1, vm.password.confirmRequired()),
    })
    .refine(data => data.password === data.confirm_password, {
      message: vm.password.confirmMismatch(),
      path: ["confirm_password"],
    });

  // Password reset request schema
  const passwordResetRequestSchema = z.object({
    email: z.string().email(vm.email.invalid()).max(50, vm.general.maxLength(50)),
  });

  // Password reset schema
  const passwordResetSchema = z
    .object({
      reset_token: z.string().min(1, vm.token.resetTokenRequired()),
      new_password: z
        .string()
        .min(8, vm.password.minLength(8))
        .max(200, vm.password.maxLength(200)),
      confirm_password: z.string().min(1, vm.password.confirmRequired()),
    })
    .refine(data => data.new_password === data.confirm_password, {
      message: vm.password.confirmMismatch(),
      path: ["confirm_password"],
    });

  // Change password schema
  const changePasswordSchema = z
    .object({
      current_password: z.string().min(1, vm.password.currentRequired()),
      new_password: z
        .string()
        .min(8, vm.password.minLength(8))
        .max(200, vm.password.maxLength(200)),
      confirm_password: z.string().min(1, vm.password.confirmRequired()),
    })
    .refine(data => data.new_password === data.confirm_password, {
      message: vm.password.confirmMismatch(),
      path: ["confirm_password"],
    })
    .refine(data => data.current_password !== data.new_password, {
      message: vm.password.differentRequired(),
      path: ["new_password"],
    });

  // Resource validation schema
  const resourceValidationSchema = z.object({
    id: z.string().min(1, vm.id.resourceIdRequired()).max(36, vm.id.invalidFormat()),
  });

  // Delete validation schema
  const deleteValidationSchema = z.object({
    ids: z
      .array(z.string().min(1, vm.id.required()))
      .min(1, vm.id.arrayRequired())
      .max(100, vm.id.maxDeleteLimit(100)),
  });

  // Email verification schema
  const emailVerificationSchema = z.object({
    token: z.string().min(1, vm.token.verificationTokenRequired()),
  });

  // Payment validation schema
  const paymentValidationSchema = z.object({
    unit: z.string().min(1, vm.payment.unitRequired()),
    price: z.number().positive(vm.payment.priceRequired()),
    drive_type: z.string().min(1, vm.payment.driveTypeRequired()),
    payment_method_id: z.string().min(1, vm.payment.paymentMethodRequired()),
  });

  return {
    loginSchema,
    signupSchema,
    passwordResetRequestSchema,
    passwordResetSchema,
    changePasswordSchema,
    resourceValidationSchema,
    deleteValidationSchema,
    emailVerificationSchema,
    paymentValidationSchema,
    vm,
  };
}

// Export validation middleware functions
export const loginValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { loginSchema, vm } = createAuthValidationSchemas(language);

  try {
    loginSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const signupValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { signupSchema, vm } = createAuthValidationSchemas(language);

  try {
    signupSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const passwordResetRequestValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { passwordResetRequestSchema, vm } = createAuthValidationSchemas(language);

  try {
    passwordResetRequestSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const passwordResetValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { passwordResetSchema, vm } = createAuthValidationSchemas(language);

  try {
    passwordResetSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const changePasswordValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { changePasswordSchema, vm } = createAuthValidationSchemas(language);

  try {
    changePasswordSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const resourceValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { resourceValidationSchema, vm } = createAuthValidationSchemas(language);

  try {
    resourceValidationSchema.parse(req.params);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const deleteValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { deleteValidationSchema, vm } = createAuthValidationSchemas(language);

  try {
    deleteValidationSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const emailVerificationValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { emailVerificationSchema, vm } = createAuthValidationSchemas(language);

  try {
    emailVerificationSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});

export const paymentValidator = expressAsyncHandler(async (req, res, next) => {
  const language = req.getLanguage?.() || "en";
  const { paymentValidationSchema, vm } = createAuthValidationSchemas(language);

  try {
    paymentValidationSchema.parse(req.body);
    next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: error.errors[0]?.message || vm.general.validationFailed(),
        errors: error.errors,
      });
      return;
    }
    next(error);
  }
});
