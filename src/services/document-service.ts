import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import prisma from "../prismaClient.js";
import { BadRequestError, NotFoundError } from "../middleware/appError.js";
import { env } from "../config/env.js";
import { uploadFileService, deleteFileService } from "./db/fahrschule/files-service.js";
import { getFileSignedUrl } from "./files/signedUrlService.js";
import { createServiceMessages } from "../utils/service-translation-helper.js";
import {
  DocumentType,
  DocumentTemplateStatus,
  StudentDocumentStatus,
  DocumentPriority,
  Prisma,
  Student,
  Branch,
} from "@prisma/client";
import {
  GenerateSpecificDocumentsOptions,
  GenerateSpecificDocumentsResult,
  GetStudentDocumentsFilters,
  GetStudentDocumentsWithTypesResult,
  DocumentSignatureFileData,
  DocumentTemplatePreviewOptions,
  DocumentTemplatePreviewResult,
  SignatureType,
  DocumentSignatureStatusResponse,
  SignatureStatus,
} from "../types/services/document-service.js";

// Import utility functions
import { formatDate } from "../utils/format-date.js";
import {
  validateTipTapJSON,
  processTipTapTemplate,
  jsonToTipTapDocument,
  convertTipTapToHTML,
  isHTMLTemplate,
  processHTMLTemplate,
} from "../utils/tiptap-utils.js";
import {
  generateDocumentPDF,
  generatePreviewPDF,
  generatePreviewHTML,
} from "../utils/pdf-generator.js";
import { getDocumentLayoutConfigService } from "./db/fahrschule/document-layout-service.js";

import {
  generateNextVersion,
  generateSampleDataForTemplate,
  getDocumentTypeDescription,
  getDocumentTypeLabel,
} from "../utils/template-utils.js";
import {
  getDataProtectionVariables,
  getConsentDeclarationVariables,
  getKostenvoranschlagVariables,
} from "../utils/document-variables.js";
import { getAllSignaturePlaceholders } from "./pdf-signature-service.js";
import { logger } from "../utils/logger.js";

// S3 client (reusing existing configuration pattern)
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

// Translation helper for service errors
const sm = createServiceMessages("en"); // Services use default English, middleware handles user language

/**
 * Calculate if a student is a minor based on their birthday
 * @param birthday - Birthday as Date object or string in format "DD.MM.YYYY"
 * @returns true if student is under 18
 */
function calculateIsMinorFromBirthday(birthday: Date | string | null | undefined): boolean {
  if (!birthday) {
    return false;
  }

  let birthDate: Date;

  // Handle Date object (from Prisma)
  if (birthday instanceof Date) {
    birthDate = birthday;
  } else if (typeof birthday === "string") {
    // Parse German date format "DD.MM.YYYY"
    const parts = birthday.split(".");
    if (parts.length !== 3) {
      return false;
    }

    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1; // JS months are 0-indexed
    const year = parseInt(parts[2], 10);

    if (isNaN(day) || isNaN(month) || isNaN(year)) {
      return false;
    }

    birthDate = new Date(year, month, day);
  } else {
    return false;
  }

  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age < 18;
}

/**
 * Extracts S3 key from a URL (presigned URL or regular S3 URL)
 */
function extractS3KeyFromUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    // Remove leading slash from pathname
    return urlObj.pathname.slice(1);
  } catch {
    // If URL parsing fails, assume it's already a key
    return url;
  }
}

/**
 * Fetches an image from S3 using AWS SDK and returns it as base64
 * Uses SDK directly instead of presigned URLs to avoid HTTP client encoding issues
 */
async function fetchS3ImageAsBase64(fileUrlOrKey: string): Promise<string | null> {
  try {
    // Extract the S3 key from URL if needed
    const fileKey = extractS3KeyFromUrl(fileUrlOrKey);

    const s3Client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });

    const command = new GetObjectCommand({
      Bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
      Key: fileKey,
    });

    const response = await s3Client.send(command);

    if (!response.Body) {
      console.error("S3 response has no body");
      return null;
    }

    // Use SDK's built-in method to convert stream to byte array
    const byteArray = await response.Body.transformToByteArray();
    let buffer = Buffer.from(byteArray);

    // Fix for corrupted PNG files uploaded with UTF-8 encoding
    // When a PNG (starting with 0x89) is uploaded as UTF-8 text, the 0x89 byte
    // gets replaced with UTF-8 replacement character (0xEF 0xBF 0xBD)
    // Detect and fix this corruption
    if (buffer[0] === 0xef && buffer[1] === 0xbf && buffer[2] === 0xbd) {
      // Create a new buffer with correct PNG signature
      const fixedBuffer = Buffer.alloc(buffer.length - 2); // -2 because we're replacing 3 bytes with 1
      fixedBuffer[0] = 0x89; // Correct PNG signature first byte
      buffer.copy(fixedBuffer, 1, 3); // Copy rest of data after the corrupted bytes
      buffer = fixedBuffer;
    }

    const contentType = response.ContentType || "image/png";
    const base64 = buffer.toString("base64");

    return `data:${contentType};base64,${base64}`;
  } catch (error: any) {
    console.error(`Failed to fetch S3 image as base64: ${error.message}`);
    return null;
  }
}

// Use Prisma input types for better type safety
export interface CreateDocumentTemplateData {
  name: string;
  description?: string;
  document_type: DocumentType;
  template_content: Prisma.InputJsonValue;
  template_variables?: Prisma.InputJsonValue;
  version?: string;
  status?: DocumentTemplateStatus;
  is_required?: boolean;
  legal_basis?: string;
  retention_period_days?: number;
  auto_generate?: boolean;
  requires_signature?: boolean;
  priority?: DocumentPriority;
  branch_ids?: string[];
  applicable_classes?: string[];
  created_by: string;
}

export interface UpdateDocumentTemplateData {
  name?: string;
  description?: string;
  template_content?: Prisma.InputJsonValue;
  template_variables?: Prisma.InputJsonValue;
  version?: string;
  status?: DocumentTemplateStatus;
  is_required?: boolean;
  legal_basis?: string;
  retention_period_days?: number;
  auto_generate?: boolean;
  requires_signature?: boolean;
  priority?: DocumentPriority;
  branch_ids?: string[];
  applicable_classes?: string[];
  created_by?: string;
}

export interface GenerateDocumentData {
  student_id: string;
  template_id: string;
  variables_data: Prisma.InputJsonValue;
  notes?: string;
  created_by?: string;
  language?: string;
}

/**
 * Document Type Variable Generators
 */

/**
 * Generate variables for DATENSCHUTZ document type
 * Note: This function assumes student.branch is validated and exists
 */
/**
 * Get generic document variables (for consent forms and other simple documents)
 */
function getGenericDocumentVariables(student: Student & { branch: Branch }, documentId: string) {
  const branch = student.branch;

  return {
    // Company information from student's branch
    company: {
      name: branch.name || "",
      address: branch.address || "",
      city: branch.city || "",
      postcode: branch.postcode || "",
      country: branch.country || "Deutschland",
      email: branch.email || "",
      phone: branch.phone || "",
    },
    // Branch information
    branch: {
      name: branch.name || "",
      address: branch.address || "",
      city: branch.city || "",
      postcode: branch.postcode || "",
      email: branch.email || "",
      phone: branch.phone || "",
    },
    // Student information
    student: {
      first_name: student.first_name || "",
      last_name: student.last_name || "",
      email: student.email || "",
      telephone: student.telephone || "",
      address: student.address || "",
      city: student.city || "",
      postcode: student.postcode || "",
      birthday: student.birthday ? formatDate(new Date(student.birthday)) : "",
    },
    // Document metadata
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
  };
}

/**
 * Calculate exact age from birthdate
 */
function calculateAge(birthDate: Date, today: Date): number {
  const age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  const dayDiff = today.getDate() - birthDate.getDate();

  // If birthday hasn't occurred yet this year, subtract 1
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    return age - 1;
  }
  return age;
}

/**
 * Get AGB (Terms & Conditions) dynamic variables
 * Enhanced with student info, minor handling, and guardian data
 */
export function getAGBVariables(
  student: Student & { branch: Branch },
  documentId: string
): {
  branch: {
    city: string;
    name: string;
    address: string;
    postcode: string;
    email: string;
    phone: string;
    owner_name: string;
  };
  student: {
    first_name: string;
    last_name: string;
    address: string;
    city: string;
    postcode: string;
    email: string;
    phone: string;
    birth_date: string;
    is_minor: boolean;
    guardian_name: string;
    guardian_phone: string;
    guardian_email: string;
    guardian_relationship: string;
    has_second_guardian: boolean;
    second_guardian_name: string;
    second_guardian_phone: string;
    second_guardian_relationship: string;
  };
  document: {
    id: string;
    generated_date: string;
  };
} {
  const branch = student.branch;

  // Calculate if student is minor (under 18)
  const birthDate = new Date(student.birthday);
  const today = new Date();
  const age = calculateAge(birthDate, today);
  const isMinor = age < 18;

  return {
    branch: {
      city: branch.city || "",
      name: branch.name || "",
      address: branch.address || "",
      postcode: branch.postcode || "",
      email: branch.email || "",
      phone: branch.phone || "",
      owner_name: branch.owner_name || branch.name || "",
    },
    student: {
      first_name: student.first_name || "",
      last_name: student.last_name || "",
      address: student.address || "",
      city: student.city || "",
      postcode: student.postcode || "",
      email: student.email || "",
      phone: student.telephone || "",
      birth_date: formatDate(birthDate),
      is_minor: isMinor,
      // Guardian information for minors
      guardian_name: student.guardian_name || "",
      guardian_phone: student.guardian_phone || "",
      guardian_email: student.guardian_email || "",
      guardian_relationship: student.guardian_relationship || "",
      has_second_guardian: !!student.second_guardian_name,
      second_guardian_name: student.second_guardian_name || "",
      second_guardian_phone: student.second_guardian_phone || "",
      second_guardian_relationship: student.second_guardian_relationship || "",
    },
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
  };
}

/**
 * Get Ausbildungsvertrag (Training Contract) dynamic variables for a specific class
 */
export async function getAusbildungsvertragVariables(
  studentId: string,
  classId: string,
  documentId: string,
  language: string = "en"
): Promise<{
  branch: {
    city: string;
    name: string;
    address: string;
    country: string;
    postcode: string;
    phone: string;
    email: string;
    owner_name: string;
  };
  payment: {
    terms: string;
  };
  pricing: {
    basic_fee: number;
    theory_exam_fee: number;
    practical_exam_fee: number;
    theory_lesson_price: number;
    driving_lesson_price: number;
  };
  student: {
    city: string;
    email: string;
    address: string;
    birth_date: string;
    birth_place: string;
    postcode: string;
    last_name: string;
    phone: string;
    first_name: string;
    salutation: string;
    is_minor: boolean;
    guardian_name: string;
    guardian_phone: string;
    guardian_email: string;
    guardian_relationship: string;
    has_second_guardian: boolean;
    second_guardian_name: string;
    second_guardian_phone: string;
    second_guardian_relationship: string;
  };
  contract: {
    id: string;
    license_class: string;
  };
  document: {
    generated_date: string;
    generated_time: string;
  };
  training: {
    night_hours: number;
    highway_hours: number;
    overland_hours: number;
    theory_basic_hours: number;
    special_drives_hours: number;
    theory_additional_hours: number;
  };
}> {
  // Create localized service messages
  const localizedSm = createServiceMessages(language);

  // Fetch the student with related data
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      branch: true,
      classes: true, // Include student classes
      price_list: {
        include: {
          items: {
            include: {
              entry_type: true,
              class: true,
              tax_rate: true,
            },
          },
        },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(localizedSm.document.studentNotFound());
  }

  if (!student.branch) {
    throw new BadRequestError(localizedSm.document.studentBranchNotFound());
  }

  // Fetch the class information
  const classInfo = await prisma.class.findUnique({
    where: { id: classId },
  });

  if (!classInfo) {
    throw new NotFoundError(localizedSm.validation.recordNotFound("Class"));
  }

  // If no price list is configured for the student
  if (!student.price_list) {
    throw new BadRequestError(localizedSm.document.noPriceListConfigured());
  }

  // Extract pricing information from the price list for the specific class
  const priceListItems = student.price_list.items.filter(
    item => item.class_id === classId && !item.deleted_at && !item.archived_at
  );

  if (priceListItems.length === 0) {
    throw new BadRequestError(
      localizedSm.custom("document.no_pricing_configured_for_class", {
        licenseClass: classInfo.name,
      })
    );
  }

  // Collect all pricing validation errors instead of throwing immediately
  const pricingErrors: string[] = [];

  // Create a flexible pricing finder with fallbacks that collects errors
  const findPriceWithFallbacks = (
    primaryType: string,
    fallbackTypes: string[] = []
  ): number | null => {
    // Try primary type first
    let item = priceListItems.find(item => item.entry_type.name === primaryType);

    // Try fallback types if primary not found
    if (!item && fallbackTypes.length > 0) {
      for (const fallbackType of fallbackTypes) {
        item = priceListItems.find(item => item.entry_type.name === fallbackType);
        if (item) {
          break;
        }
      }
    }

    if (!item) {
      const availableTypes = priceListItems.map(item => item.entry_type.name).join(", ");
      const fallbackText =
        fallbackTypes.length > 0
          ? ` ${localizedSm.custom("document.or_fallbacks")} [${fallbackTypes.join(", ")}]`
          : "";
      pricingErrors.push(
        localizedSm.custom("document.missing_pricing_entry", {
          primaryType,
          fallbackText,
          licenseClass: classInfo.name,
          availableTypes,
        })
      );
      return null;
    }

    const basePrice = Number(item.main_class_price);
    const taxRate = Number(item.tax_rate.rate) / 100;
    return basePrice + basePrice * taxRate;
  };

  // Extract required pricing with tax included - collect all errors first
  const basic_fee = findPriceWithFallbacks("Grundbetrag") || 0;
  const theory_exam_fee =
    findPriceWithFallbacks("Theoretische Prüfung", ["TÜV Gebühr Theorie"]) || 0;
  const practical_exam_fee =
    findPriceWithFallbacks("Prüfungsfahrt", ["Praktische Prüfung", "TÜV Gebühr Praxis"]) || 0;
  const theory_lesson_price =
    findPriceWithFallbacks("Theorie", ["Lehrmaterial", "Grundbetrag"]) || 0;
  const driving_lesson_price =
    findPriceWithFallbacks("Übungsfahrt", [
      "Autobahnfahrt",
      "Nachtfahrt/Beleuchtungsfahrt",
      "Grundfahraufgabe",
    ]) || 0;

  // Check if any pricing is missing and throw comprehensive error
  if (pricingErrors.length > 0) {
    const errorMessage = `${localizedSm.custom("document.pricing_config_incomplete", { licenseClass: classInfo.name })}:\n${pricingErrors.map(err => `• ${err}`).join("\n")}`;
    throw new BadRequestError(errorMessage);
  }

  // Get training hours for the specific class
  const trainingHours = await prisma.trainingHours.findMany({
    where: {
      class_id: classId,
      deleted_at: null,
      archived_at: null,
    },
  });

  // Note: Some classes (like B96, AM, etc.) may not have all training hour types
  // as they don't require Sonderfahrten by German regulations.
  // We return 0 for missing types instead of throwing an error.

  const getTrainingHours = (type: string): number => {
    const trainingHour = trainingHours.find(th => th.type === type);
    // Return 0 if training hour type doesn't exist for this class
    // This is valid for classes that don't require certain training types
    return trainingHour?.mandatory_hours ?? 0;
  };

  // Map training hours - these use the TrainingHoursType enum values
  const training = {
    night_hours: getTrainingHours("SPECIAL_NIGHT"),
    highway_hours: getTrainingHours("SPECIAL_HIGHWAY"),
    overland_hours: getTrainingHours("SPECIAL_RURAL"),
    theory_basic_hours: getTrainingHours("THEORY"),
    special_drives_hours: getTrainingHours("PRACTICAL"),
    theory_additional_hours: 2, // This might be a fixed value or another training type
  };

  // Generate current date and time
  const now = new Date();
  const generatedDate = formatDate(now);
  const generatedTime = now.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });

  // Calculate if student is minor (under 18)
  const birthDate = student.birthday ? new Date(student.birthday) : null;
  let isMinor = false;
  if (birthDate) {
    const today = new Date();
    const age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    const dayDiff = today.getDate() - birthDate.getDate();
    // If birthday hasn't occurred yet this year, subtract 1
    const actualAge = monthDiff < 0 || (monthDiff === 0 && dayDiff < 0) ? age - 1 : age;
    isMinor = actualAge < 18;
  }

  return {
    branch: {
      city: student.branch.city,
      name: student.branch.name,
      address: student.branch.address,
      country: student.branch.country || "Deutschland",
      postcode: student.branch.postcode,
      phone: student.branch.phone || "",
      email: student.branch.email || "",
      owner_name: student.branch.owner_name || student.branch.name,
    },
    payment: {
      terms: "innerhalb von 14 Tagen nach Rechnungstellung", // Default payment terms
    },
    pricing: {
      basic_fee,
      theory_exam_fee,
      practical_exam_fee,
      theory_lesson_price,
      driving_lesson_price,
    },
    student: {
      city: student.city,
      email: student.email,
      address: student.address,
      birth_date: birthDate ? formatDate(birthDate) : "",
      birth_place: student.place_of_birth || "",
      postcode: student.postcode,
      last_name: student.last_name,
      phone: student.telephone || "",
      first_name: student.first_name,
      salutation: student.salutation || "",
      // Minor and guardian information
      is_minor: isMinor,
      guardian_name: student.guardian_name || "",
      guardian_phone: student.guardian_phone || "",
      guardian_email: student.guardian_email || "",
      guardian_relationship: student.guardian_relationship || "",
      has_second_guardian: !!student.second_guardian_name,
      second_guardian_name: student.second_guardian_name || "",
      second_guardian_phone: student.second_guardian_phone || "",
      second_guardian_relationship: student.second_guardian_relationship || "",
    },
    contract: {
      id: documentId, // Use the generated document ID as contract ID
      license_class: classInfo.name,
    },
    document: {
      generated_date: generatedDate,
      generated_time: generatedTime,
    },
    training,
  };
}

/**
 * Generate Ausbildungsvertrag documents for all student's classes
 */
async function generateAusbildungsvertragDocuments(
  data: GenerateDocumentData,
  template: any,
  activeVersion: any,
  student: any, // Student object should include branch: { id: string }
  localizedSm: any
) {
  // Get student's enrolled classes
  const studentWithClasses = await prisma.student.findUnique({
    where: { id: data.student_id },
    include: {
      classes: true,
    },
  });

  if (!studentWithClasses?.classes || studentWithClasses.classes.length === 0) {
    throw new BadRequestError(localizedSm.validation.recordNotFound("Student classes"));
  }

  const generatedDocuments = [];
  const classErrors: string[] = [];

  for (const studentClass of studentWithClasses.classes) {
    try {
      // Check if a contract document already exists for this class
      const existingClassDocument = await prisma.studentDocument.findFirst({
        where: {
          student_id: data.student_id,
          template_id: data.template_id,
          document_type: DocumentType.TRAINING_CONTRACT,
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
          variables_data: {
            path: ["class_id"],
            equals: studentClass.id,
          },
        },
      });

      if (existingClassDocument) {
        continue;
      }

      // FIRST: Validate variables for this specific class (using temporary document ID)
      const tempDocumentId = `temp-${Date.now()}-${studentClass.id}`;
      const contractVariables = await getAusbildungsvertragVariables(
        student.id,
        studentClass.id,
        tempDocumentId,
        data.language || "en"
      );

      // ONLY after validation passes: Create document for this class with German naming
      const classDocument = await prisma.studentDocument.create({
        data: {
          student_id: data.student_id,
          template_id: data.template_id,
          document_name: `Ausbildungsvertrag Klasse ${studentClass.name} - ${student.first_name} ${student.last_name}`,
          document_type: template.document_type,
          status: StudentDocumentStatus.DRAFT,
          version_used: activeVersion.version,
          signature_required: template.requires_signature, // Capture signature requirement at generation time
          notes: data.notes,
          created_by: data.created_by,
          variables_data: {
            class_id: studentClass.id, // Store class_id for duplicate checking
          },
        },
      });

      // Update variables with actual document ID
      contractVariables.contract.id = classDocument.id;

      const templateVariables = {
        ...contractVariables,
        ...((activeVersion.template_variables as Record<string, any>) || {}),
        ...((data.variables_data as Record<string, any>) || {}),
        class_id: studentClass.id, // Include class_id in variables
      };

      try {
        // Render HTML content - support both HTML templates and TipTap JSON
        let renderedContent: string;
        if (isHTMLTemplate(activeVersion.template_content)) {
          renderedContent = processHTMLTemplate(
            activeVersion.template_content as string,
            templateVariables
          );
        } else if (validateTipTapJSON(activeVersion.template_content)) {
          const tipTapDoc = jsonToTipTapDocument(activeVersion.template_content);
          renderedContent = processTipTapTemplate(tipTapDoc, templateVariables);
        } else {
          throw new BadRequestError(localizedSm.custom("document.invalid_tiptap_format"));
        }

        // Fetch the global layout configuration
        const layoutConfig = await getDocumentLayoutConfigService();

        // Generate PDF with layout configuration
        const pdfBuffer = await generateDocumentPDF(renderedContent, "de", layoutConfig);
        const fileName = `ausbildungsvertrag_klasse_${studentClass.name.toLowerCase()}_${Date.now()}.pdf`;
        const { fileRecord } = await uploadFileService({
          file: {
            name: fileName,
            data: pdfBuffer,
            mimetype: "application/pdf",
            size: pdfBuffer.length,
          },
          bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
        });

        try {
          // Calculate expiry date
          const expiresAt = new Date();
          expiresAt.setDate(expiresAt.getDate() + template.retention_period_days);

          // Complete the document
          const completedDocument = await prisma.studentDocument.update({
            where: { id: classDocument.id },
            data: {
              status: StudentDocumentStatus.GENERATED,
              variables_data: templateVariables,
              generated_at: new Date(),
              expires_at: expiresAt,
              pdf_file_id: fileRecord.id,
              gdpr_consent_given: true,
              gdpr_consent_at: new Date(),
            },
            include: {
              student: {
                include: {
                  branch: true,
                },
              },
              template: true,
            },
          });

          generatedDocuments.push(completedDocument);
        } catch (updateError) {
          // Clean up uploaded file if document update fails
          await deleteFileService(fileRecord.id);
          throw updateError;
        }
      } catch (processingError) {
        // Clean up the created document on any processing failure
        await prisma.studentDocument.delete({ where: { id: classDocument.id } });
        throw processingError;
      }
    } catch (classError) {
      // Collect error for this class
      const errorMessage = classError instanceof Error ? classError.message : String(classError);
      classErrors.push(
        localizedSm.custom("document.class_error_format", {
          className: studentClass.name,
          errorMessage,
        })
      );

      // For single class scenarios, throw immediately with detailed error
      if (studentWithClasses.classes.length === 1) {
        throw classError;
      }
      // Continue with other classes for multi-class scenarios
    }
  }

  // If no documents were generated, provide comprehensive error message
  if (generatedDocuments.length === 0) {
    if (classErrors.length > 0) {
      const errorMessage = `${localizedSm.custom("document.failed_generate_all_classes")}:\n${classErrors.map(err => `• ${err}`).join("\n")}`;
      throw new BadRequestError(errorMessage);
    } else {
      throw new BadRequestError(localizedSm.custom("document.no_documents_generated_any_class"));
    }
  }

  // Return the first generated document (or could return array of all)
  return generatedDocuments[0];
}

/**
 * Document Template Management
 */

/**
 * Get template creation dependencies (branches, classes, document types, etc.)
 */
export async function getTemplateCreationDependencies() {
  try {
    const [branches, classes, documentTypes, documentPriorities, documentStatuses] =
      await Promise.all([
        // Get active branches
        prisma.branch.findMany({
          where: {
            deleted_at: null,
            is_active: true,
          },
          select: {
            id: true,
            name: true,
            address: true,
            city: true,
            postcode: true,
          },
          orderBy: { name: "asc" },
        }),

        // Get active classes
        prisma.class.findMany({
          where: {
            deleted_at: null,
            is_active: true,
          },
          select: {
            id: true,
            name: true,
            description: true,
            category: true,
          },
          orderBy: { name: "asc" },
        }),

        // Get all document types from enum
        Object.values(DocumentType),

        // Get all document priorities from enum
        Object.values(DocumentPriority),

        // Get all document template statuses from enum
        Object.values(DocumentTemplateStatus),
      ]);

    return {
      branches,
      classes,
      documentTypes: documentTypes.map(type => ({
        value: type,
        label: type
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, l => l.toUpperCase()),
        description: getDocumentTypeDescription(type),
      })),
      documentPriorities: documentPriorities.map(priority => ({
        value: priority,
        label: priority.charAt(0) + priority.slice(1).toLowerCase(),
      })),
      documentStatuses: documentStatuses.map(status => ({
        value: status,
        label: status
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/\b\w/g, l => l.toUpperCase()),
      })),
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new BadRequestError(
        `${sm.custom("document.template_dependencies_failed")}: ${error.message}`
      );
    }
    throw new BadRequestError(sm.custom("document.template_dependencies_failed"));
  }
}

export async function createDocumentTemplate(data: CreateDocumentTemplateData) {
  try {
    // Auto-generate version if not provided
    const version = data.version || (await generateNextVersion(data.name));

    const template = await prisma.documentTemplate.create({
      data: {
        name: data.name,
        description: data.description,
        document_type: data.document_type,
        template_content: data.template_content,
        template_variables: data.template_variables || {},
        version: version,
        status: data.status || DocumentTemplateStatus.ACTIVE,
        is_required: data.is_required || false,
        legal_basis: data.legal_basis,
        retention_period_days: data.retention_period_days || 3650,
        auto_generate: data.auto_generate || false,
        requires_signature: data.requires_signature || false,
        priority: data.priority || "MEDIUM",
        created_by: data.created_by,
        applicable_classes: data.applicable_classes || [],
        branches: {
          connect: data.branch_ids?.map(id => ({ id })) || [],
        },
        template_versions: {
          create: {
            version: version,
            template_content: data.template_content,
            template_variables: data.template_variables || {},
            created_by: data.created_by,
            is_active: true,
          },
        },
      },
      include: {
        template_versions: true,
        branches: true,
      },
    });

    return template;
  } catch (error) {
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.templateCreationFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.templateCreationFailed());
  }
}

export async function updateDocumentTemplate(id: string, data: UpdateDocumentTemplateData) {
  try {
    const existingTemplate = await prisma.documentTemplate.findUnique({
      where: { id },
      include: { template_versions: true },
    });

    if (!existingTemplate) {
      throw new NotFoundError(sm.document.templateNotFound());
    }

    // Create new version if content changed
    const shouldCreateNewVersion =
      data.template_content && data.template_content !== existingTemplate.template_content;

    // Check if requires_signature is being changed
    const signatureRequirementChanged =
      data.requires_signature !== undefined &&
      data.requires_signature !== existingTemplate.requires_signature;

    const template = await prisma.documentTemplate.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        template_content: data.template_content,
        template_variables: data.template_variables,
        version: data.version || existingTemplate.version,
        is_required: data.is_required,
        legal_basis: data.legal_basis,
        retention_period_days: data.retention_period_days,
        auto_generate: data.auto_generate,
        requires_signature: data.requires_signature,
        priority: data.priority,
        template_versions: shouldCreateNewVersion
          ? {
              updateMany: {
                where: { template_id: id },
                data: { is_active: false },
              },
              create: {
                version: data.version || `${existingTemplate.version}-updated`,
                template_content: data.template_content!,
                template_variables: data.template_variables || {},
                created_by: data.created_by,
                is_active: true,
              },
            }
          : undefined,
        applicable_classes: data.applicable_classes || undefined,
      },
      include: {
        template_versions: true,
        branches: true,
      },
    });

    // Propagate signature requirement change to existing unsigned student documents
    if (signatureRequirementChanged) {
      await prisma.studentDocument.updateMany({
        where: {
          template_id: id,
          deleted_at: null,
          status: { in: ["DRAFT", "GENERATED"] },
        },
        data: {
          signature_required: data.requires_signature!,
        },
      });
    }

    return template;
  } catch (error) {
    if (error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.templateUpdateFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.templateUpdateFailed());
  }
}

export async function getDocumentTemplateById(id: string) {
  const template = await prisma.documentTemplate.findUnique({
    where: { id, deleted_at: null },
    include: {
      branches: true,
      template_versions: {
        where: { is_active: true },
        take: 1,
      },
      _count: {
        select: { student_documents: true },
      },
    },
  });

  if (!template) {
    throw new NotFoundError(sm.document.templateNotFound());
  }

  return template;
}

export async function getDocumentTemplates(filters?: {
  branch_ids?: string[];
  document_type?: DocumentType;
  status?: DocumentTemplateStatus;
  is_required?: boolean;
}) {
  const where: Prisma.DocumentTemplateWhereInput = { deleted_at: null };

  // Handle many-to-many branch filtering
  if (filters?.branch_ids && filters.branch_ids.length > 0) {
    where.branches = {
      some: {
        id: {
          in: filters.branch_ids,
        },
      },
    };
  }

  if (filters?.document_type) {
    where.document_type = filters.document_type;
  }
  if (filters?.status) {
    where.status = filters.status;
  }

  const templates = await prisma.documentTemplate.findMany({
    where,
    orderBy: { created_at: "desc" },
    include: {
      branches: true,
      template_versions: {
        where: { is_active: true },
        take: 1,
      },
      _count: {
        select: { student_documents: true },
      },
    },
  });

  return templates;
}

export async function disableDocumentTemplate(id: string) {
  try {
    const existingTemplate = await prisma.documentTemplate.findUnique({
      where: { id },
    });

    if (!existingTemplate) {
      throw new NotFoundError(sm.document.templateNotFound());
    }

    if (existingTemplate.status === DocumentTemplateStatus.INACTIVE) {
      throw new BadRequestError(sm.document.templateAlreadyDisabled());
    }

    await prisma.documentTemplate.update({
      where: { id },
      data: {
        status: DocumentTemplateStatus.INACTIVE,
        archived_at: new Date(),
      },
    });

    return { success: true };
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.templateDisableFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.templateDisableFailed());
  }
}

export async function reactivateDocumentTemplate(id: string) {
  try {
    const existingTemplate = await prisma.documentTemplate.findUnique({
      where: { id },
    });

    if (!existingTemplate) {
      throw new NotFoundError(sm.document.templateNotFound());
    }

    if (existingTemplate.status === DocumentTemplateStatus.ACTIVE) {
      throw new BadRequestError(sm.document.templateAlreadyActive());
    }

    if (existingTemplate.status === DocumentTemplateStatus.ARCHIVED) {
      throw new BadRequestError(sm.document.templateArchivedCannotReactivate());
    }

    await prisma.documentTemplate.update({
      where: { id },
      data: {
        status: DocumentTemplateStatus.ACTIVE,
        archived_at: null,
      },
    });

    return { success: true };
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.templateReactivateFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.templateReactivateFailed());
  }
}

/**
 * Bulk update status for multiple document templates
 * @param ids - Array of template IDs
 * @param status - New status to set
 * @returns Object with success flag, message, and count of updated templates
 */
export async function bulkUpdateTemplateStatus(
  ids: string[],
  status: DocumentTemplateStatus
): Promise<{ success: boolean; message: string; updated: number }> {
  try {
    if (!ids || ids.length === 0) {
      throw new BadRequestError(sm.document.bulkNoTemplatesProvided());
    }

    // Validate status
    const validStatuses = Object.values(DocumentTemplateStatus);
    if (!validStatuses.includes(status)) {
      throw new BadRequestError(sm.document.bulkInvalidStatus());
    }

    // Verify templates exist
    const existingTemplates = await prisma.documentTemplate.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true },
    });

    if (existingTemplates.length === 0) {
      throw new BadRequestError(sm.document.bulkNoValidTemplatesFound());
    }

    // Filter out archived templates if trying to reactivate (archived cannot be reactivated)
    const validTemplateIds = existingTemplates
      .filter(t => {
        // If setting to ACTIVE, exclude currently archived templates
        if (status === DocumentTemplateStatus.ACTIVE) {
          return t.status !== DocumentTemplateStatus.ARCHIVED;
        }
        return true;
      })
      .map(t => t.id);

    if (validTemplateIds.length === 0) {
      throw new BadRequestError(sm.document.bulkNoValidTemplatesFound());
    }

    // Perform bulk update
    const updateData: Prisma.DocumentTemplateUpdateManyMutationInput = {
      status,
      updated_at: new Date(),
    };

    // If archiving, set archived_at
    if (status === DocumentTemplateStatus.ARCHIVED) {
      updateData.archived_at = new Date();
    }

    // If reactivating, clear archived_at
    if (status === DocumentTemplateStatus.ACTIVE) {
      updateData.archived_at = null;
    }

    const result = await prisma.documentTemplate.updateMany({
      where: { id: { in: validTemplateIds } },
      data: updateData,
    });

    return {
      success: true,
      message: sm.document.bulkStatusUpdated(result.count),
      updated: result.count,
    };
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.bulkStatusUpdateFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.bulkStatusUpdateFailed());
  }
}

/**
 * Bulk assign branches to multiple document templates (adds to existing branches)
 * @param ids - Array of template IDs
 * @param branchIds - Array of branch IDs to add
 * @returns Object with success flag, message, and count of updated templates
 */
export async function bulkAssignBranchesToTemplates(
  ids: string[],
  branchIds: string[]
): Promise<{ success: boolean; message: string; updated: number }> {
  try {
    if (!ids || ids.length === 0) {
      throw new BadRequestError(sm.document.bulkNoTemplatesProvided());
    }

    if (!branchIds || branchIds.length === 0) {
      throw new BadRequestError(sm.document.bulkNoBranchesProvided());
    }

    // Verify templates exist
    const existingTemplates = await prisma.documentTemplate.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });

    if (existingTemplates.length === 0) {
      throw new BadRequestError(sm.document.bulkNoValidTemplatesFound());
    }

    // Verify branches exist
    const existingBranches = await prisma.branch.findMany({
      where: { id: { in: branchIds }, deleted_at: null },
      select: { id: true },
    });

    if (existingBranches.length === 0) {
      throw new BadRequestError(sm.document.bulkNoBranchesProvided());
    }

    const validBranchIds = existingBranches.map(b => b.id);
    const validTemplateIds = existingTemplates.map(t => t.id);

    // Connect branches to templates (this adds to existing, not replaces)
    let updatedCount = 0;
    for (const templateId of validTemplateIds) {
      await prisma.documentTemplate.update({
        where: { id: templateId },
        data: {
          branches: {
            connect: validBranchIds.map(id => ({ id })),
          },
          updated_at: new Date(),
        },
      });
      updatedCount++;
    }

    return {
      success: true,
      message: sm.document.bulkBranchesAssigned(updatedCount),
      updated: updatedCount,
    };
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.bulkAssignBranchesFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.bulkAssignBranchesFailed());
  }
}

export async function deleteDocumentTemplate(id: string) {
  try {
    const existingTemplate = await prisma.documentTemplate.findUnique({
      where: { id },
    });

    if (!existingTemplate) {
      throw new NotFoundError(sm.document.templateNotFound());
    }

    // Check if template has active student documents
    const documentCount = await prisma.studentDocument.count({
      where: {
        template_id: id,
        status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
      },
    });

    if (documentCount > 0) {
      throw new BadRequestError(sm.document.templateHasActiveDocuments());
    }

    await prisma.documentTemplate.update({
      where: { id },
      data: {
        status: DocumentTemplateStatus.ARCHIVED,
        deleted_at: new Date(),
      },
    });

    return { success: true };
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.templateDeletionFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.templateDeletionFailed());
  }
}

/**
 * Student Document Management
 */
export async function generateStudentDocument(data: GenerateDocumentData) {
  try {
    // Create localized service messages
    const language = data.language || "en";
    const localizedSm = createServiceMessages(language);

    // Get template and student data
    const [template, student] = await Promise.all([
      prisma.documentTemplate.findUnique({
        where: { id: data.template_id },
        include: {
          template_versions: {
            where: { is_active: true },
            take: 1,
          },
        },
      }),
      prisma.student.findUnique({
        where: { id: data.student_id },
        include: {
          branch: true,
          classes: true, // Required for COST_ESTIMATE document type
        },
      }),
    ]);

    if (!template) {
      throw new NotFoundError(localizedSm.document.templateNotFound());
    }
    if (template.status !== DocumentTemplateStatus.ACTIVE) {
      throw new BadRequestError(localizedSm.document.templateNotActiveForPreview());
    }
    if (!student) {
      throw new NotFoundError(localizedSm.document.studentNotFound());
    }
    if (!student.branch) {
      throw new BadRequestError(localizedSm.document.studentBranchNotFound());
    }
    if (student.branch.deleted_at) {
      throw new BadRequestError(localizedSm.document.studentBranchDeleted());
    }

    const activeVersion = template.template_versions[0];
    if (!activeVersion) {
      throw new BadRequestError(localizedSm.document.noActiveTemplateVersion());
    }

    // Check for existing active document
    const existingDocument = await prisma.studentDocument.findFirst({
      where: {
        student_id: data.student_id,
        template_id: data.template_id,
        status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
      },
    });

    if (existingDocument) {
      throw new BadRequestError(localizedSm.document.activeDocumentExists());
    }

    // Step 1: Create StudentDocument record first to get the document ID
    const initialDocument = await prisma.studentDocument.create({
      data: {
        student_id: data.student_id,
        template_id: data.template_id,
        document_name: `${template.name} - ${student.first_name} ${student.last_name}`,
        document_type: template.document_type,
        status: StudentDocumentStatus.DRAFT,
        version_used: activeVersion.version,
        signature_required: template.requires_signature, // Capture signature requirement at generation time
        notes: data.notes,
        created_by: data.created_by,
      },
    });

    // Step 2: Generate template variables using the document ID
    let templateVariables: Record<string, any>;

    // Use document type specific variable generators (only dynamic variables)
    if (template.document_type === DocumentType.DATA_PROTECTION) {
      templateVariables = {
        ...((data.variables_data as Record<string, any>) || {}),
        ...getDataProtectionVariables(student, initialDocument.id),
      };
    } else if (template.document_type === DocumentType.CONSENT_FORM) {
      templateVariables = {
        ...((data.variables_data as Record<string, any>) || {}),
        ...getConsentDeclarationVariables(student, initialDocument.id),
      };
    } else if (template.document_type === DocumentType.TERMS_AND_CONDITIONS) {
      templateVariables = {
        ...getAGBVariables(student, initialDocument.id),
        ...((activeVersion.template_variables as Record<string, any>) || {}),
        ...((data.variables_data as Record<string, any>) || {}),
      };
    } else if (template.document_type === DocumentType.TRAINING_CONTRACT) {
      // Clean up the initial document since TRAINING_CONTRACT requires special handling
      await prisma.studentDocument.delete({ where: { id: initialDocument.id } });

      // Delegate to specialized function for handling multiple classes
      return await generateAusbildungsvertragDocuments(
        data,
        template,
        activeVersion,
        student,
        localizedSm
      );
    } else if (template.document_type === DocumentType.COST_ESTIMATE) {
      // KOSTENVORANSCHLAG (Cost Estimate) requires price list selection
      const priceListId = (data.variables_data as Record<string, any>)?.price_list_id;
      if (!priceListId) {
        // Clean up the created document
        await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
        throw new BadRequestError(localizedSm.custom("document.price_list_required"));
      }

      // Generate cost estimate variables from price list and training hours
      templateVariables = {
        ...((data.variables_data as Record<string, any>) || {}),
        ...(await getKostenvoranschlagVariables(student, initialDocument.id, priceListId)),
      };
    } else {
      // For other document types (EINVERSTAENDNISERKLAERUNG, etc.), use generic variables
      templateVariables = {
        ...getGenericDocumentVariables(student, initialDocument.id),
        ...((activeVersion.template_variables as Record<string, any>) || {}),
        ...((data.variables_data as Record<string, any>) || {}),
      };
    }

    // Render HTML content - support both HTML templates and TipTap JSON
    let renderedContent: string;

    try {
      // Check if template is HTML format (e.g., Kostenvoranschlag)
      if (isHTMLTemplate(activeVersion.template_content)) {
        // Process HTML template directly with Handlebars
        renderedContent = processHTMLTemplate(
          activeVersion.template_content as string,
          templateVariables
        );
      } else if (validateTipTapJSON(activeVersion.template_content)) {
        // Process TipTap JSON template
        const tipTapDoc = jsonToTipTapDocument(activeVersion.template_content);
        renderedContent = processTipTapTemplate(tipTapDoc, templateVariables);
      } else {
        throw new Error("Invalid template format - must be HTML or TipTap JSON");
      }
    } catch (templateError) {
      // Clean up the created document on template processing failure
      await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
      throw new BadRequestError(
        `${localizedSm.document.generationFailed()}: ${localizedSm.custom("document.template_processing_failed")} - ${templateError.message}`
      );
    }

    // Step 3: Generate PDF and upload to S3
    try {
      // Fetch the global layout configuration
      const layoutConfig = await getDocumentLayoutConfigService();

      // Check if document requires drivingSchool signature and validate configuration
      if (renderedContent.includes('data-type="drivingSchool"')) {
        if (!layoutConfig?.signature_file_id || !layoutConfig?.signature_file?.url) {
          // Clean up the created document
          await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
          throw new BadRequestError(
            localizedSm.custom("document.school_signature_required_but_not_configured")
          );
        }

        // Replace placeholder with actual signature image in HTML before PDF generation
        try {
          // Use AWS SDK directly to fetch the image (avoids HTTP client encoding issues)
          const signatureBase64 = await fetchS3ImageAsBase64(layoutConfig.signature_file!.url);
          if (!signatureBase64) {
            throw new Error("Failed to fetch signature from S3");
          }
          const signatureUrl = signatureBase64;

          const placeholderRegex =
            /<div[^>]*class="signature-placeholder"[^>]*data-type="drivingSchool"[^>]*>.*?<div class="signature-label"[^>]*>.*?<\/div>\s*<\/div>/gis;

          renderedContent = renderedContent.replace(placeholderRegex, match => {
            // Extract dimensions from the placeholder
            const widthMatch = match.match(/data-width="(\d+)"/);
            const heightMatch = match.match(/data-height="(\d+)"/);
            const width = widthMatch ? widthMatch[1] : "150";
            const height = heightMatch ? heightMatch[1] : "75";

            // Extract the label if present
            const labelMatch = match.match(/<div class="signature-label"[^>]*>(.*?)<\/div>/);
            const label = labelMatch ? labelMatch[1] : "";

            // Replace with signature image and dashed line (always rendered) - add page-break-inside: avoid
            return `
              <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
                ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
                <img src="${signatureUrl}" alt="School Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
                <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
              </div>
            `.trim();
          });
        } catch (error) {
          console.error("Failed to inject school signature in HTML:", error);
          // Continue with original HTML if injection fails
        }
      }

      // Generate PDF using existing Puppeteer infrastructure with layout configuration
      // Use German as default language for documents
      const pdfBuffer = await generateDocumentPDF(renderedContent, "de", layoutConfig);

      // Upload PDF using existing file service
      const fileName = `${template.document_type.toLowerCase()}_${Date.now()}.pdf`;
      const { fileRecord } = await uploadFileService({
        file: {
          name: fileName,
          data: pdfBuffer,
          mimetype: "application/pdf",
          size: pdfBuffer.length,
        },
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
      });

      try {
        // Step 3: Calculate expiry date
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + template.retention_period_days);

        // Step 4: Update the StudentDocument with PDF file and complete the generation
        const studentDocument = await prisma.studentDocument.update({
          where: { id: initialDocument.id },
          data: {
            status: StudentDocumentStatus.GENERATED,
            variables_data: templateVariables,
            generated_at: new Date(),
            expires_at: expiresAt,
            pdf_file_id: fileRecord.id,
            gdpr_consent_given: true,
            gdpr_consent_at: new Date(),
          },
          include: {
            student: {
              include: {
                branch: true,
              },
            },
            template: true,
          },
        });

        return studentDocument;
      } catch (updateError) {
        // Clean up uploaded file if document update fails
        await deleteFileService(fileRecord.id);
        throw updateError;
      }
    } catch (pdfError) {
      // Clean up the created document on PDF generation/upload failure
      await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
      throw new BadRequestError(
        `${localizedSm.document.generationFailed()}: ${localizedSm.custom("document.pdf_generation_failed")} - ${pdfError.message}`
      );
    }
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof BadRequestError) {
      throw error;
    }
    // Create localized service messages for error handling
    const language = data.language || "en";
    const errorSm = createServiceMessages(language);
    if (error instanceof Error) {
      throw new BadRequestError(`${errorSm.document.generationFailed()}: ${error.message}`);
    }
    throw new BadRequestError(errorSm.document.generationFailed());
  }
}

/**
 * Generate a training contract document for a specific class
 * This is used when assigning a new class to an existing student
 */
export async function generateDocumentForClass(
  studentId: string,
  templateId: string,
  classId: string,
  createdBy?: string,
  language: string = "en"
): Promise<any> {
  const localizedSm = createServiceMessages(language);

  // Get template and student data
  const [template, student, classInfo] = await Promise.all([
    prisma.documentTemplate.findUnique({
      where: { id: templateId },
      include: {
        template_versions: {
          where: { is_active: true },
          take: 1,
        },
      },
    }),
    prisma.student.findUnique({
      where: { id: studentId },
      include: {
        branch: true,
        classes: true,
      },
    }),
    prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, name: true },
    }),
  ]);

  if (!template) {
    throw new NotFoundError(localizedSm.document.templateNotFound());
  }
  if (template.status !== DocumentTemplateStatus.ACTIVE) {
    throw new BadRequestError(localizedSm.document.templateNotActiveForPreview());
  }
  if (!student) {
    throw new NotFoundError(localizedSm.document.studentNotFound());
  }
  if (!student.branch) {
    throw new BadRequestError(localizedSm.document.studentBranchNotFound());
  }
  if (!classInfo) {
    throw new NotFoundError(localizedSm.validation.recordNotFound("Class"));
  }

  // Check if student is enrolled in this class
  const isEnrolled = student.classes.some(c => c.id === classId);
  if (!isEnrolled) {
    throw new BadRequestError(
      localizedSm.custom("student.class_not_assigned", { classId: classInfo.name })
    );
  }

  const activeVersion = template.template_versions[0];
  if (!activeVersion) {
    throw new BadRequestError(localizedSm.document.noActiveTemplateVersion());
  }

  // Check for existing active document for this class
  const existingDocument = await prisma.studentDocument.findFirst({
    where: {
      student_id: studentId,
      template_id: templateId,
      document_type: DocumentType.TRAINING_CONTRACT,
      status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
      archived_at: null,
      deleted_at: null,
      variables_data: {
        path: ["class_id"],
        equals: classId,
      },
    },
  });

  if (existingDocument) {
    throw new BadRequestError(
      localizedSm.custom("document.contract_exists_for_class", { className: classInfo.name })
    );
  }

  // Generate contract variables for this specific class
  const tempDocumentId = `temp-${Date.now()}-${classId}`;
  const contractVariables = await getAusbildungsvertragVariables(
    studentId,
    classId,
    tempDocumentId,
    language
  );

  // Create the document record
  const classDocument = await prisma.studentDocument.create({
    data: {
      student_id: studentId,
      template_id: templateId,
      document_name: `Ausbildungsvertrag Klasse ${classInfo.name} - ${student.first_name} ${student.last_name}`,
      document_type: DocumentType.TRAINING_CONTRACT,
      status: StudentDocumentStatus.DRAFT,
      version_used: activeVersion.version,
      signature_required: template.requires_signature,
      created_by: createdBy,
      variables_data: {
        class_id: classId,
      },
    },
  });

  // Update variables with actual document ID
  contractVariables.contract.id = classDocument.id;

  const templateVariables = {
    ...contractVariables,
    ...((activeVersion.template_variables as Record<string, any>) || {}),
    class_id: classId,
  };

  try {
    // Render HTML content - support both HTML templates and TipTap JSON
    let renderedContent: string;
    if (isHTMLTemplate(activeVersion.template_content)) {
      renderedContent = processHTMLTemplate(
        activeVersion.template_content as string,
        templateVariables
      );
    } else if (validateTipTapJSON(activeVersion.template_content)) {
      const tipTapDoc = jsonToTipTapDocument(activeVersion.template_content);
      renderedContent = processTipTapTemplate(tipTapDoc, templateVariables);
    } else {
      throw new BadRequestError(localizedSm.custom("document.invalid_tiptap_format"));
    }

    // Fetch the global layout configuration
    const layoutConfig = await getDocumentLayoutConfigService();

    // Generate PDF with layout configuration
    const pdfBuffer = await generateDocumentPDF(renderedContent, "de", layoutConfig);
    const fileName = `ausbildungsvertrag_klasse_${classInfo.name.toLowerCase()}_${Date.now()}.pdf`;
    const { fileRecord } = await uploadFileService({
      file: {
        name: fileName,
        data: pdfBuffer,
        mimetype: "application/pdf",
        size: pdfBuffer.length,
      },
      bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
    });

    try {
      // Calculate expiry date
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + template.retention_period_days);

      // Complete the document
      const completedDocument = await prisma.studentDocument.update({
        where: { id: classDocument.id },
        data: {
          status: StudentDocumentStatus.GENERATED,
          variables_data: templateVariables,
          generated_at: new Date(),
          expires_at: expiresAt,
          pdf_file_id: fileRecord.id,
          gdpr_consent_given: true,
          gdpr_consent_at: new Date(),
        },
        include: {
          student: {
            include: {
              branch: true,
            },
          },
          template: true,
        },
      });

      return completedDocument;
    } catch (updateError) {
      // Clean up uploaded file if document update fails
      await deleteFileService(fileRecord.id);
      throw updateError;
    }
  } catch (processingError) {
    // Clean up the created document on any processing failure
    await prisma.studentDocument.delete({ where: { id: classDocument.id } });
    throw processingError;
  }
}

/**
 * Get signature status for a student document
 * Returns which signatures have been collected and which are pending
 */
export async function getDocumentSignatureStatus(
  documentId: string,
  language: string = "en"
): Promise<DocumentSignatureStatusResponse> {
  const sm = createServiceMessages(language);

  const document = await prisma.studentDocument.findUnique({
    where: { id: documentId },
    include: {
      student: true,
      template: {
        include: {
          template_versions: {
            where: { is_active: true },
            take: 1,
          },
        },
      },
    },
  });

  if (!document) {
    throw new NotFoundError(sm.document.documentNotFound());
  }

  const student = document.student;
  const activeVersion = document.template.template_versions[0];

  // Check if driving school signature is configured
  const layoutConfig = await getDocumentLayoutConfigService();
  const drivingSchoolSignatureConfigured = Boolean(layoutConfig?.signature_file_id);

  // Check which signature placeholders exist in the template
  let hasStudentPlaceholder = false;
  let hasGuardian1Placeholder = false;
  let hasGuardian2Placeholder = false;
  let hasDrivingSchoolPlaceholder = false;

  if (activeVersion) {
    const tipTapDoc = jsonToTipTapDocument(activeVersion.template_content);
    const renderedContent = processTipTapTemplate(
      tipTapDoc,
      document.variables_data as Record<string, any>
    );
    hasStudentPlaceholder = renderedContent.includes('data-type="student"');
    hasGuardian1Placeholder =
      renderedContent.includes('data-type="guardian1"') ||
      renderedContent.includes('data-type="guardian"'); // Support legacy
    hasGuardian2Placeholder = renderedContent.includes('data-type="guardian2"');
    hasDrivingSchoolPlaceholder = renderedContent.includes('data-type="drivingSchool"');
  }

  // Determine if guardians are required based on student record
  // Guardian signatures only required if student is a minor AND has guardian info
  const isMinor = calculateIsMinorFromBirthday(student.birthday);
  const hasGuardian1 = isMinor && Boolean(student.guardian_name);
  const hasGuardian2 = isMinor && Boolean(student.second_guardian_name);

  // Get student's full name for display
  const studentFullName = `${student.first_name} ${student.last_name}`.trim();

  // Build signature status response
  // Driving school signature is auto-embedded when student/guardian signs, not user-signable
  const drivingSchoolStatus: SignatureStatus = {
    signed: Boolean(document.signature_file_id),
    signedAt: document.signed_at,
    required: hasDrivingSchoolPlaceholder,
  };

  const studentStatus: SignatureStatus = {
    signed: Boolean(document.student_signature_file_id),
    signedAt: document.student_signed_at,
    required: hasStudentPlaceholder,
    signerName: studentFullName, // Add student's full name for display
  };

  const guardian1Status: SignatureStatus = {
    signed: Boolean(document.guardian1_signature_file_id),
    signedAt: document.guardian1_signed_at,
    required: hasGuardian1Placeholder && hasGuardian1,
    signerName: student.guardian_name,
    actualSignerName: document.guardian1_signer_name,
  };

  const guardian2Status: SignatureStatus = {
    signed: Boolean(document.guardian2_signature_file_id),
    signedAt: document.guardian2_signed_at,
    required: hasGuardian2Placeholder && hasGuardian2,
    signerName: student.second_guardian_name,
    actualSignerName: document.guardian2_signer_name,
  };

  // Check if all required signatures are collected
  const fullySignedRequired =
    (!drivingSchoolStatus.required || drivingSchoolStatus.signed) &&
    (!studentStatus.required || studentStatus.signed) &&
    (!guardian1Status.required || guardian1Status.signed) &&
    (!guardian2Status.required || guardian2Status.signed);

  return {
    documentId,
    fullySignedRequired,
    drivingSchoolSignatureConfigured, // Frontend needs this to show proper error if not configured
    drivingSchool: drivingSchoolStatus,
    student: studentStatus,
    guardian1: guardian1Status,
    guardian2: guardian2Status,
  };
}

/**
 * Sign a student document with support for multiple signature types
 * Note: Driving school signature is NOT user-signable - it's automatically embedded
 * when a student or guardian signs the document.
 */
export async function signStudentDocument(
  documentId: string,
  signatureFile: DocumentSignatureFileData,
  signatureType: SignatureType | "instructor" | "guardian" = "student",
  options?: {
    signerName?: string;
    confirmedIdentity?: boolean;
    language?: string; // Language for error messages
  }
) {
  const language = options?.language || "en"; // Default to English for service messages
  const sm = createServiceMessages(language);

  try {
    // Map legacy signature types to new types
    let mappedSignatureType: SignatureType = signatureType as SignatureType;
    if (signatureType === "guardian") {
      mappedSignatureType = "guardian1"; // Map legacy 'guardian' to 'guardian1'
    }
    if (signatureType === "instructor") {
      throw new BadRequestError(sm.document.instructorSignatureNotSupported());
    }

    // Driving school signature is NOT user-signable - it's auto-embedded when student/guardian signs
    if (mappedSignatureType === "drivingSchool") {
      throw new BadRequestError(sm.document.drivingSchoolSignatureAutoEmbedded());
    }

    // Validate signature type (only student and guardian signatures are user-signable)
    const VALID_USER_SIGNATURE_TYPES: SignatureType[] = ["student", "guardian1", "guardian2"];
    if (!VALID_USER_SIGNATURE_TYPES.includes(mappedSignatureType)) {
      throw new BadRequestError(sm.document.invalidSignatureType());
    }

    // Check if driving school signature is configured - required before any document can be signed
    const layoutConfig = await getDocumentLayoutConfigService();
    if (!layoutConfig?.signature_file_id) {
      throw new BadRequestError(sm.document.drivingSchoolSignatureNotConfigured());
    }

    // Validate identity confirmation
    if (options?.confirmedIdentity !== true) {
      throw new BadRequestError(sm.document.identityConfirmationRequired());
    }

    // Validate signer name for guardian signatures
    if (
      (mappedSignatureType === "guardian1" || mappedSignatureType === "guardian2") &&
      !options?.signerName
    ) {
      throw new BadRequestError(sm.document.signerNameRequired());
    }

    const document = await prisma.studentDocument.findUnique({
      where: { id: documentId },
      include: {
        template: {
          include: {
            template_versions: {
              where: { is_active: true },
              take: 1,
            },
          },
        },
        student: {
          include: { branch: true },
        },
      },
    });

    if (!document) {
      throw new NotFoundError(sm.document.documentNotFound());
    }

    // Allow signing if status is GENERATED or partially signed (still GENERATED for multi-sig)
    if (
      document.status !== StudentDocumentStatus.GENERATED &&
      document.status !== StudentDocumentStatus.SIGNED
    ) {
      throw new BadRequestError(sm.document.mustBeGeneratedToSign());
    }

    if (!document.pdf_file_id) {
      throw new BadRequestError(sm.document.noPdfToSign());
    }

    // Check if this signature type has already been signed
    const alreadySigned = checkSignatureAlreadySigned(document, mappedSignatureType);
    if (alreadySigned) {
      // Instead of throwing an error, sync the document status and return current state
      // This handles the case where the signature exists but clients don't see it as signed
      const syncedDocument = await syncDocumentSignatureStatus(documentId, document);
      return syncedDocument;
    }

    const activeVersion = document.template.template_versions[0];
    if (!activeVersion) {
      throw new BadRequestError(sm.document.noActiveTemplateVersion());
    }

    // Regenerate HTML to check for signature placeholder
    const tipTapDoc = jsonToTipTapDocument(activeVersion.template_content);
    let renderedContent = processTipTapTemplate(
      tipTapDoc,
      document.variables_data as Record<string, any>
    );

    // Map signature type to HTML placeholder type
    const placeholderType = mappedSignatureType === "guardian1" ? "guardian1" : mappedSignatureType;

    // Verify document has this signature type placeholder (also check legacy 'guardian' for guardian1)
    const hasPlaceholder =
      renderedContent.includes(`data-type="${placeholderType}"`) ||
      (mappedSignatureType === "guardian1" && renderedContent.includes('data-type="guardian"'));

    if (!hasPlaceholder) {
      throw new BadRequestError(sm.document.noSignaturePlaceholder(mappedSignatureType));
    }

    // STEP 1: Upload signature image to S3 (for audit trail)
    const { fileRecord: signatureFileRecord } = await uploadFileService({
      file: signatureFile,
      bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
    });

    try {
      // Generate presigned URL for the signature
      const signaturePresignedUrl = await getFileSignedUrl(signatureFileRecord.id, 7200);

      // STEP 2: Inject the signature in HTML
      const placeholderPatterns = [placeholderType];
      if (mappedSignatureType === "guardian1") {
        placeholderPatterns.push("guardian"); // Also match legacy 'guardian' type
      }

      for (const pattern of placeholderPatterns) {
        const placeholderRegex = new RegExp(
          `<div[^>]*class="signature-placeholder"[^>]*data-type="${pattern}"[^>]*>.*?<div class="signature-label"[^>]*>.*?</div>\\s*</div>`,
          "gis"
        );

        renderedContent = renderedContent.replace(placeholderRegex, match => {
          const widthMatch = match.match(/data-width="(\d+)"/);
          const heightMatch = match.match(/data-height="(\d+)"/);
          const width = widthMatch ? widthMatch[1] : "150";
          const height = heightMatch ? heightMatch[1] : "75";

          const labelMatch = match.match(/<div class="signature-label"[^>]*>(.*?)<\/div>/);
          const label = labelMatch ? labelMatch[1] : "";

          return `
            <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
              ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
              <img src="${signaturePresignedUrl}" alt="${mappedSignatureType} Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
              <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
            </div>
          `.trim();
        });
      }

      // STEP 3: Inject any previously collected signatures
      renderedContent = await injectExistingSignatures(
        document,
        renderedContent,
        mappedSignatureType
      );

      // STEP 4: Also inject driving school signature if not already embedded
      // We already verified layoutConfig has signature_file_id at the start
      let shouldUpdateDrivingSchoolSignature = false;
      if (!document.signature_file_id && renderedContent.includes('data-type="drivingSchool"')) {
        const schoolSignatureBase64 = await fetchS3ImageAsBase64(layoutConfig.signature_file!.url);
        if (schoolSignatureBase64) {
          const schoolPlaceholderRegex =
            /<div[^>]*class="signature-placeholder"[^>]*data-type="drivingSchool"[^>]*>.*?<div class="signature-label"[^>]*>.*?<\/div>\s*<\/div>/gis;

          renderedContent = renderedContent.replace(schoolPlaceholderRegex, match => {
            const widthMatch = match.match(/data-width="(\d+)"/);
            const heightMatch = match.match(/data-height="(\d+)"/);
            const width = widthMatch ? widthMatch[1] : "150";
            const height = heightMatch ? heightMatch[1] : "75";

            const labelMatch = match.match(/<div class="signature-label"[^>]*>(.*?)<\/div>/);
            const label = labelMatch ? labelMatch[1] : "";

            return `
              <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
                ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
                <img src="${schoolSignatureBase64}" alt="School Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
                <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
              </div>
            `.trim();
          });
          // Mark that we need to update the driving school signature in the database
          shouldUpdateDrivingSchoolSignature = true;
        }
      }

      // STEP 5: Generate new PDF with signature
      const pdfBuffer = await generateDocumentPDF(renderedContent, "de", layoutConfig);

      // STEP 6: Upload new PDF
      const fileName = `${document.document_type.toLowerCase()}_signed_${Date.now()}.pdf`;
      const { fileRecord: newPdfFile } = await uploadFileService({
        file: {
          name: fileName,
          data: pdfBuffer,
          mimetype: "application/pdf",
          size: pdfBuffer.length,
        },
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
      });

      // STEP 7: Delete old PDF
      if (document.pdf_file_id) {
        await deleteFileService(document.pdf_file_id);
      }

      // STEP 8: Build update data based on signature type
      const updateData = buildSignatureUpdateData(
        mappedSignatureType,
        signatureFileRecord.id,
        options?.signerName
      );

      // If driving school signature was embedded, add it to update data
      if (shouldUpdateDrivingSchoolSignature && layoutConfig.signature_file_id) {
        // Use the layout config's signature file ID (not creating a new upload)
        // We reference the same signature file that's in the layout config
        updateData.signature_file_id = layoutConfig.signature_file_id;
        updateData.signed_at = new Date();
      }

      // STEP 9: Determine which signatures are required and check if all will be collected
      // Check which signature placeholders exist in the template
      const hasStudentPlaceholder = renderedContent.includes('data-type="student"');
      const hasGuardian1Placeholder =
        renderedContent.includes('data-type="guardian1"') ||
        renderedContent.includes('data-type="guardian"');
      const hasGuardian2Placeholder = renderedContent.includes('data-type="guardian2"');
      const hasDrivingSchoolPlaceholder = renderedContent.includes('data-type="drivingSchool"');

      // Check if guardians are required based on student record
      // Guardian signatures only required if student is a minor AND has guardian info
      const isMinor = calculateIsMinorFromBirthday(document.student.birthday);
      const hasGuardian1 = isMinor && Boolean(document.student.guardian_name);
      const hasGuardian2 = isMinor && Boolean(document.student.second_guardian_name);

      // Determine what signatures will be present AFTER this update
      const willHaveDrivingSchool =
        Boolean(updateData.signature_file_id) || Boolean(document.signature_file_id);
      const willHaveStudent =
        mappedSignatureType === "student" || Boolean(document.student_signature_file_id);
      const willHaveGuardian1 =
        mappedSignatureType === "guardian1" || Boolean(document.guardian1_signature_file_id);
      const willHaveGuardian2 =
        mappedSignatureType === "guardian2" || Boolean(document.guardian2_signature_file_id);

      // Check if all required signatures will be collected after this update
      const allSignaturesCollected =
        (!hasDrivingSchoolPlaceholder || willHaveDrivingSchool) &&
        (!hasStudentPlaceholder || willHaveStudent) &&
        (!(hasGuardian1Placeholder && hasGuardian1) || willHaveGuardian1) &&
        (!(hasGuardian2Placeholder && hasGuardian2) || willHaveGuardian2);

      // Only mark as SIGNED if all required signatures are collected
      // Otherwise keep as GENERATED (partially signed)
      const newStatus = allSignaturesCollected
        ? StudentDocumentStatus.SIGNED
        : StudentDocumentStatus.GENERATED;

      // STEP 10: Update document
      const updatedDocument = await prisma.studentDocument.update({
        where: { id: documentId },
        data: {
          ...updateData,
          pdf_file_id: newPdfFile.id,
          status: newStatus,
        },
        include: {
          student: {
            include: {
              branch: true,
            },
          },
          template: true,
          pdf_file: true, // Include pdf_file for frontend to get download URL
        },
      });

      return updatedDocument;
    } catch (updateError) {
      // Rollback: Clean up uploaded signature file if PDF generation or update fails
      await deleteFileService(signatureFileRecord.id);
      throw updateError;
    }
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof BadRequestError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.signingFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.signingFailed());
  }
}

/**
 * Check if a specific signature type has already been signed
 */
function checkSignatureAlreadySigned(
  document: {
    signature_file_id: string | null;
    student_signature_file_id: string | null;
    guardian1_signature_file_id: string | null;
    guardian2_signature_file_id: string | null;
  },
  signatureType: SignatureType
): boolean {
  switch (signatureType) {
    case "drivingSchool":
      return Boolean(document.signature_file_id);
    case "student":
      return Boolean(document.student_signature_file_id);
    case "guardian1":
      return Boolean(document.guardian1_signature_file_id);
    case "guardian2":
      return Boolean(document.guardian2_signature_file_id);
    default:
      return false;
  }
}

/**
 * Sync document signature status when a signature already exists
 * This handles the case where a signature was collected but the document
 * status wasn't properly updated, causing clients to show it as unsigned.
 *
 * Instead of throwing an error, this function:
 * 1. Checks if all required signatures are collected
 * 2. If so, updates the document status to SIGNED
 * 3. Returns the document with correct status for client sync
 */
async function syncDocumentSignatureStatus(documentId: string, document: any) {
  // Get the active template version content
  const activeVersion = document.template?.template_versions?.[0];
  const templateContent = activeVersion?.template_content || document.template?.template_content;

  // Convert template content to check placeholders
  let renderedContent = "";
  let templateProcessingFailed = false;

  if (templateContent) {
    try {
      const tipTapDoc = jsonToTipTapDocument(templateContent);
      renderedContent = processTipTapTemplate(
        tipTapDoc,
        document.variables_data as Record<string, any>
      );
    } catch (error) {
      console.warn(`Failed to process template for signature sync: ${error}`);
      templateProcessingFailed = true;
    }
  } else {
    templateProcessingFailed = true;
  }

  // Check if guardians are required based on student record
  // Guardian signatures only required if student is a minor AND has guardian info
  const isMinor = calculateIsMinorFromBirthday(document.student?.birthday);
  const hasGuardian1 = isMinor && Boolean(document.student?.guardian_name);
  const hasGuardian2 = isMinor && Boolean(document.student?.second_guardian_name);

  // Check what signatures exist in the document
  const hasDrivingSchool = Boolean(document.signature_file_id);
  const hasStudent = Boolean(document.student_signature_file_id);
  const hasGuardian1Sig = Boolean(document.guardian1_signature_file_id);
  const hasGuardian2Sig = Boolean(document.guardian2_signature_file_id);

  let allSignaturesCollected = false;

  if (!templateProcessingFailed && renderedContent) {
    // Check which signature placeholders exist in template
    const hasStudentPlaceholder = renderedContent.includes('data-type="student"');
    const hasGuardian1Placeholder =
      renderedContent.includes('data-type="guardian1"') ||
      renderedContent.includes('data-type="guardian"');
    const hasGuardian2Placeholder = renderedContent.includes('data-type="guardian2"');
    const hasDrivingSchoolPlaceholder = renderedContent.includes('data-type="drivingSchool"');

    // Check if all required signatures are collected
    allSignaturesCollected =
      (!hasDrivingSchoolPlaceholder || hasDrivingSchool) &&
      (!hasStudentPlaceholder || hasStudent) &&
      (!(hasGuardian1Placeholder && hasGuardian1) || hasGuardian1Sig) &&
      (!(hasGuardian2Placeholder && hasGuardian2) || hasGuardian2Sig);
  } else {
    // Fallback: If template processing failed, use simpler logic
    // Consider all signatures collected if:
    // - Student signature exists (always required if signature_required is true)
    // - Guardian signatures exist if student has guardians
    if (document.signature_required) {
      const studentSignatureOk = hasStudent;
      const guardian1Ok = !hasGuardian1 || hasGuardian1Sig;
      const guardian2Ok = !hasGuardian2 || hasGuardian2Sig;
      allSignaturesCollected = studentSignatureOk && guardian1Ok && guardian2Ok;
    } else {
      // If signature not required, consider it complete
      allSignaturesCollected = true;
    }
  }

  // If all signatures are collected but status isn't SIGNED, update it
  const needsStatusUpdate =
    allSignaturesCollected && document.status !== StudentDocumentStatus.SIGNED;

  console.log(
    `[syncDocumentSignatureStatus] Document ${documentId}: allSignaturesCollected=${allSignaturesCollected}, currentStatus=${document.status}, needsStatusUpdate=${needsStatusUpdate}`
  );

  if (needsStatusUpdate) {
    console.log(`[syncDocumentSignatureStatus] Updating document ${documentId} status to SIGNED`);
    const updatedDocument = await prisma.studentDocument.update({
      where: { id: documentId },
      data: {
        status: StudentDocumentStatus.SIGNED,
        // Also set signed_at if not already set
        ...(document.signed_at ? {} : { signed_at: new Date() }),
      },
      include: {
        student: {
          include: {
            branch: true,
          },
        },
        template: true,
        pdf_file: true,
      },
    });
    return updatedDocument;
  }

  // Return the current document without changes
  // Re-fetch to ensure we have all includes
  console.log(
    `[syncDocumentSignatureStatus] Returning current document ${documentId} (no status update needed)`
  );
  const currentDocument = await prisma.studentDocument.findUnique({
    where: { id: documentId },
    include: {
      student: {
        include: {
          branch: true,
        },
      },
      template: true,
      pdf_file: true,
    },
  });

  if (!currentDocument) {
    throw new NotFoundError(`Document ${documentId} not found during sync`);
  }

  return currentDocument;
}

/**
 * Build the Prisma update data for a specific signature type
 */
function buildSignatureUpdateData(
  signatureType: SignatureType,
  signatureFileId: string,
  signerName?: string
): Record<string, any> {
  const now = new Date();

  switch (signatureType) {
    case "drivingSchool":
      return {
        signature_file_id: signatureFileId,
        signed_at: now,
      };
    case "student":
      return {
        student_signature_file_id: signatureFileId,
        student_signed_at: now,
      };
    case "guardian1":
      return {
        guardian1_signature_file_id: signatureFileId,
        guardian1_signed_at: now,
        guardian1_signer_name: signerName,
      };
    case "guardian2":
      return {
        guardian2_signature_file_id: signatureFileId,
        guardian2_signed_at: now,
        guardian2_signer_name: signerName,
      };
    default:
      return {};
  }
}

/**
 * Inject any existing signatures into the rendered HTML
 */
async function injectExistingSignatures(
  document: {
    signature_file_id: string | null;
    student_signature_file_id: string | null;
    guardian1_signature_file_id: string | null;
    guardian2_signature_file_id: string | null;
  },
  renderedContent: string,
  currentSignatureType: SignatureType
): Promise<string> {
  // Get all existing signatures except the current one being added
  const signaturestoInject: { type: SignatureType | "guardian"; fileId: string }[] = [];

  if (document.signature_file_id && currentSignatureType !== "drivingSchool") {
    signaturestoInject.push({ type: "drivingSchool", fileId: document.signature_file_id });
  }
  if (document.student_signature_file_id && currentSignatureType !== "student") {
    signaturestoInject.push({ type: "student", fileId: document.student_signature_file_id });
  }
  if (document.guardian1_signature_file_id && currentSignatureType !== "guardian1") {
    signaturestoInject.push({ type: "guardian1", fileId: document.guardian1_signature_file_id });
    signaturestoInject.push({ type: "guardian", fileId: document.guardian1_signature_file_id }); // Legacy
  }
  if (document.guardian2_signature_file_id && currentSignatureType !== "guardian2") {
    signaturestoInject.push({ type: "guardian2", fileId: document.guardian2_signature_file_id });
  }

  for (const sig of signaturestoInject) {
    try {
      const signatureUrl = await getFileSignedUrl(sig.fileId, 7200);

      const placeholderRegex = new RegExp(
        `<div[^>]*class="signature-placeholder"[^>]*data-type="${sig.type}"[^>]*>.*?<div class="signature-label"[^>]*>.*?</div>\\s*</div>`,
        "gis"
      );

      renderedContent = renderedContent.replace(placeholderRegex, match => {
        const widthMatch = match.match(/data-width="(\d+)"/);
        const heightMatch = match.match(/data-height="(\d+)"/);
        const width = widthMatch ? widthMatch[1] : "150";
        const height = heightMatch ? heightMatch[1] : "75";

        const labelMatch = match.match(/<div class="signature-label"[^>]*>(.*?)<\/div>/);
        const label = labelMatch ? labelMatch[1] : "";

        return `
          <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
            ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
            <img src="${signatureUrl}" alt="${sig.type} Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
            <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
          </div>
        `.trim();
      });
    } catch (error) {
      console.warn(`Failed to inject existing ${sig.type} signature:`, error);
    }
  }

  return renderedContent;
}

export async function getStudentDocuments(
  filters?: GetStudentDocumentsFilters,
  language: string = "en"
): Promise<GetStudentDocumentsWithTypesResult> {
  const where: Prisma.StudentDocumentWhereInput = {};
  if (filters?.student_id) {
    where.student_id = filters.student_id;
  }
  if (filters?.template_id) {
    where.template_id = filters.template_id;
  }
  if (filters?.document_type) {
    where.document_type = filters.document_type;
  }
  if (filters?.status) {
    where.status = filters.status;
  }
  if (filters?.branch_id) {
    where.student = { branch_id: filters.branch_id };
  }
  if (filters?.created_from || filters?.created_to) {
    where.created_at = {};
    if (filters.created_from) {
      where.created_at.gte = filters.created_from;
    }
    if (filters.created_to) {
      where.created_at.lte = filters.created_to;
    }
  }
  if (filters?.expires_from || filters?.expires_to) {
    where.expires_at = {};
    if (filters.expires_from) {
      where.expires_at.gte = filters.expires_from;
    }
    if (filters.expires_to) {
      where.expires_at.lte = filters.expires_to;
    }
  }

  // Fetch documents
  const documents = await prisma.studentDocument.findMany({
    where,
    orderBy: { created_at: "desc" },
    include: {
      student: {
        include: {
          branch: true,
          classes: true,
        },
      },
      template: {
        include: {
          template_versions: {
            where: { is_active: true },
            take: 1,
          },
        },
      },
    },
  });

  // Build available document types from templates applicable to this student's branch/classes
  let allDocumentTypes: Array<{
    value: DocumentType;
    label: string;
    description: string;
    template_id?: string;
    is_active?: boolean;
  }> = [];

  if (filters?.student_id) {
    // Get student's branch and classes for template filtering
    const student =
      documents[0]?.student ??
      (await prisma.student.findUnique({
        where: { id: filters.student_id },
        include: { branch: true, classes: true },
      }));

    if (student) {
      const classIds = (student as any).classes?.map((c: any) => c.id) ?? [];
      const branchId = student.branch_id;

      // Find active templates applicable to this student
      const applicableTemplates = await prisma.documentTemplate.findMany({
        where: {
          status: DocumentTemplateStatus.ACTIVE,
          document_type: {
            notIn: [
              DocumentType.OTHER,
              DocumentType.EXCUSE_LETTER,
              DocumentType.EXAM_APPLICATION,
              DocumentType.TRAINING_CERTIFICATE,
              DocumentType.COST_ESTIMATE,
            ],
          },
          OR: [
            { branches: { some: { id: branchId } } },
            { branches: { none: {} } }, // Global templates
          ],
          ...(classIds.length > 0 ? { applicable_classes: { hasSome: classIds } } : {}),
        },
        select: {
          id: true,
          document_type: true,
          name: true,
          template_versions: {
            where: { is_active: true },
            take: 1,
            select: { id: true },
          },
        },
      });

      // Only include templates that have an active version
      allDocumentTypes = applicableTemplates
        .filter(t => t.template_versions.length > 0)
        .map(t => ({
          value: t.document_type,
          label: getDocumentTypeLabel(t.document_type, language),
          description: t.name,
          template_id: t.id,
          is_active: true,
        }));
    }
  } else {
    // Fallback: return all document types (admin/global view)
    allDocumentTypes = Object.values(DocumentType)
      .filter(type => type !== DocumentType.OTHER)
      .map(type => ({
        value: type,
        label: getDocumentTypeLabel(type, language),
        description: getDocumentTypeDescription(type, language),
      }));
  }

  // Add translated document_type and signature counts to each document
  const documentsWithTranslation = documents.map(doc => {
    // Calculate signature counts based on template placeholders
    // This matches the logic in getDocumentsForSignSession for consistency
    let requiredSignaturesCount = 0;
    let completedSignaturesCount = 0;

    // Archived documents should NEVER need signatures - skip calculation entirely
    if (doc.archived_at) {
      // Archived documents have 0 required signatures
      requiredSignaturesCount = 0;
      completedSignaturesCount = 0;
    } else if (doc.signature_required) {
      // Get active template version content
      const activeVersion = doc.template?.template_versions?.[0];
      const templateContent = activeVersion?.template_content || doc.template?.template_content;

      // Check if student is a minor - guardian signatures only required for minors
      const isMinor = calculateIsMinorFromBirthday(doc.student?.birthday);

      // Check if student has guardians (only relevant if student is a minor)
      const hasGuardian1 = isMinor && Boolean(doc.student?.guardian_name);
      const hasGuardian2 = isMinor && Boolean(doc.student?.second_guardian_name);

      if (templateContent) {
        try {
          // Get all signature placeholders from the template
          const placeholders = getAllSignaturePlaceholders(templateContent as any);

          // Count required signatures based on UNIQUE placeholder types
          // Templates may have multiple placeholders of the same type, but we only track
          // one signature per type (student, guardian1, guardian2)
          // drivingSchool is auto-embedded, not user-signable
          // Guardian signatures only required if student is a minor AND has a guardian
          const countedTypes = new Set<string>();
          for (const placeholder of placeholders) {
            if (placeholder.type === "student" && !countedTypes.has("student")) {
              countedTypes.add("student");
              requiredSignaturesCount++;
            } else if (
              (placeholder.type === "guardian1" || placeholder.type === "guardian") &&
              hasGuardian1 &&
              !countedTypes.has("guardian1")
            ) {
              countedTypes.add("guardian1");
              requiredSignaturesCount++;
            } else if (
              placeholder.type === "guardian2" &&
              hasGuardian2 &&
              !countedTypes.has("guardian2")
            ) {
              countedTypes.add("guardian2");
              requiredSignaturesCount++;
            }
            // drivingSchool placeholders are NOT counted - they're auto-embedded
          }
        } catch (error) {
          // Fallback: if signature is required but can't parse template, assume 1
          console.warn(`Failed to parse template placeholders for document ${doc.id}:`, error);
          requiredSignaturesCount = 1;
        }
      } else {
        // No template content, but signature is required - assume at least 1
        requiredSignaturesCount = 1;
      }

      // Count completed signatures based on signature file IDs
      if (doc.student_signature_file_id) {
        completedSignaturesCount++;
      }
      if (doc.guardian1_signature_file_id) {
        completedSignaturesCount++;
      }
      if (doc.guardian2_signature_file_id) {
        completedSignaturesCount++;
      }
      // Also check legacy signature_file_id if student_signature_file_id is not set
      if (!doc.student_signature_file_id && doc.signature_file_id) {
        completedSignaturesCount++;
      }
    }

    return {
      ...doc,
      document_type_translated: getDocumentTypeLabel(doc.document_type, language),
      required_signatures_count: requiredSignaturesCount,
      completed_signatures_count: completedSignaturesCount,
    };
  });

  return {
    documents: documentsWithTranslation,
    availableDocumentTypes: allDocumentTypes,
  };
}

export async function getDocumentDownloadUrl(documentId: string) {
  try {
    const document = await prisma.studentDocument.findUnique({
      where: { id: documentId },
      include: { pdf_file: true },
    });

    if (!document) {
      throw new NotFoundError(sm.document.documentNotFound());
    }

    if (!document.pdf_file) {
      throw new BadRequestError(sm.document.noPdfFile());
    }

    // Generate signed URL for private bucket access
    const command = new GetObjectCommand({
      Bucket: document.pdf_file.bucket,
      Key: document.pdf_file.file_name,
    });

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

    return { download_url: signedUrl };
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof BadRequestError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.downloadUrlFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.downloadUrlFailed());
  }
}

/**
 * Auto-generate documents for a student using student data directly
 * Used during student creation when student object is already available
 * Handles errors gracefully - skips failed documents and continues with others
 */
export async function autoGenerateDocumentsForStudentWithData(
  studentId: string,
  branchId: string,
  classIds: string[],
  createdBy?: string,
  documentTypes?: DocumentType[]
) {
  try {
    // Get auto-generate templates for student's branch and classes
    const whereClause: any = {
      auto_generate: true,
      status: DocumentTemplateStatus.ACTIVE,
    };

    // Add document type filtering if specified
    if (documentTypes && documentTypes.length > 0) {
      whereClause.document_type = { in: documentTypes };
    }

    const templates = await prisma.documentTemplate.findMany({
      where: {
        ...whereClause,
        OR: [
          {
            branches: {
              some: {
                id: branchId,
              },
            },
          },
          {
            branches: {
              none: {}, // Templates not assigned to any branches (global templates)
            },
          },
        ],
        applicable_classes: {
          hasSome: classIds,
        },
      },
      include: {
        template_versions: {
          where: { is_active: true },
          take: 1,
        },
      },
    });

    const generatedDocuments = [];
    const failedDocuments = [];

    // Generate documents - handle errors gracefully, skip failed ones and continue
    for (const template of templates) {
      try {
        // Check if document already exists
        const existingDocument = await prisma.studentDocument.findFirst({
          where: {
            student_id: studentId,
            template_id: template.id,
            status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
          },
        });

        if (!existingDocument) {
          const document = await generateStudentDocument({
            student_id: studentId,
            template_id: template.id,
            variables_data: {}, // Use default template variables
            notes: sm.document.autoGeneratedNote(),
            created_by: createdBy,
          });
          generatedDocuments.push(document);
        }
      } catch (docError) {
        // Log the error but continue with other documents
        console.error(
          `⚠️  Failed to generate document from template "${template.name}" (${template.id}):`,
          docError instanceof Error ? docError.message : docError
        );
        failedDocuments.push({
          templateId: template.id,
          templateName: template.name,
          error: docError instanceof Error ? docError.message : "Unknown error",
        });
        // Continue to next template
      }
    }

    // Log summary
    if (failedDocuments.length > 0) {
      console.warn(
        `⚠️  Document generation summary for student ${studentId}:`,
        `\n   ✅ Generated: ${generatedDocuments.length}`,
        `\n   ❌ Failed: ${failedDocuments.length}`,
        `\n   Failed templates:`,
        failedDocuments.map(f => `\n      - ${f.templateName}: ${f.error}`).join("")
      );
    }

    return {
      generatedDocuments,
      failedDocuments,
      summary: {
        total: templates.length,
        generated: generatedDocuments.length,
        failed: failedDocuments.length,
      },
    };
  } catch (error) {
    // Only throw for critical errors (like database connection issues)
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.autoGenerationFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.autoGenerationFailed());
  }
}

export async function autoGenerateDocumentsForStudent(
  studentId: string,
  createdBy?: string,
  documentTypes?: DocumentType[]
) {
  try {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        branch: true,
        classes: true,
      },
    });

    if (!student) {
      throw new NotFoundError(sm.document.studentNotFound());
    }

    // Get auto-generate templates for student's branch and classes
    const whereClause: any = {
      auto_generate: true,
      status: DocumentTemplateStatus.ACTIVE,
    };

    // Add document type filtering if specified
    if (documentTypes && documentTypes.length > 0) {
      whereClause.document_type = { in: documentTypes };
    }

    const templates = await prisma.documentTemplate.findMany({
      where: {
        ...whereClause,
        OR: [
          {
            branches: {
              some: {
                id: student.branch_id,
              },
            },
          },
          {
            branches: {
              none: {}, // Templates not assigned to any branches (global templates)
            },
          },
        ],
        applicable_classes: {
          hasSome: (student.classes ?? []).map(c => c.id),
        },
      },
      include: {
        template_versions: {
          where: { is_active: true },
          take: 1,
        },
      },
    });

    const generatedDocuments = [];

    // Generate documents without try-catch so errors propagate for transaction rollback
    for (const template of templates) {
      // Check if document already exists
      const existingDocument = await prisma.studentDocument.findFirst({
        where: {
          student_id: studentId,
          template_id: template.id,
          status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
        },
      });

      if (!existingDocument) {
        const document = await generateStudentDocument({
          student_id: studentId,
          template_id: template.id,
          variables_data: {}, // Use default template variables
          notes: sm.document.autoGeneratedNote(),
          created_by: createdBy,
        });
        generatedDocuments.push(document);
      }
    }

    return generatedDocuments;
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof BadRequestError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.autoGenerationFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.autoGenerationFailed());
  }
}

/**
 * Generate specific documents for student by template IDs
 * Useful when you need to generate only certain documents rather than all missing ones
 */
export async function generateSpecificDocumentsForStudent(
  studentId: string,
  templateIds: string[],
  options: GenerateSpecificDocumentsOptions = {}
): Promise<GenerateSpecificDocumentsResult> {
  try {
    const {
      skipExisting = true,
      forceRegenerate = false,
      customVariables = {},
      created_by,
    } = options;

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        branch: true,
        classes: true,
      },
    });

    if (!student) {
      throw new NotFoundError(sm.document.studentNotFound());
    }

    // Get the specified templates
    const templates = await prisma.documentTemplate.findMany({
      where: {
        id: { in: templateIds },
        status: DocumentTemplateStatus.ACTIVE,
      },
      include: {
        template_versions: {
          where: { is_active: true },
          take: 1,
        },
      },
    });

    if (templates.length === 0) {
      throw new BadRequestError(sm.custom("document.no_valid_templates_found"));
    }

    // Check for templates that don't exist
    const foundTemplateIds = templates.map(t => t.id);
    const missingTemplateIds = templateIds.filter(id => !foundTemplateIds.includes(id));

    const results = {
      generatedDocuments: [],
      skippedDocuments: [],
      errors: [],
      missingTemplates: missingTemplateIds,
    };

    for (const template of templates) {
      try {
        // Check if document already exists (not deleted, not archived/expired)
        // This prevents duplicate consent docs per student
        const existingDocument = await prisma.studentDocument.findFirst({
          where: {
            student_id: studentId,
            template_id: template.id,
            deleted_at: null, // Exclude soft-deleted documents
            status: {
              in: [
                StudentDocumentStatus.DRAFT,
                StudentDocumentStatus.GENERATED,
                StudentDocumentStatus.SIGNED,
                StudentDocumentStatus.COMPLETED,
              ],
            },
          },
        });

        if (existingDocument) {
          if (forceRegenerate) {
            // Archive the existing document
            await prisma.studentDocument.update({
              where: { id: existingDocument.id },
              data: {
                status: StudentDocumentStatus.ARCHIVED,
                notes: `${existingDocument.notes || ""} [Archived due to regeneration]`,
              },
            });
          } else if (skipExisting) {
            results.skippedDocuments.push({
              templateId: template.id,
              templateName: template.name,
              existingDocumentId: existingDocument.id,
              reason: "Document already exists",
            });
            continue;
          } else {
            results.errors.push({
              templateId: template.id,
              templateName: template.name,
              error: "Document already exists and forceRegenerate is false",
            });
            continue;
          }
        }

        // Generate the document with only custom variables (no stored template variables)
        const variablesData = customVariables;

        const document = await generateStudentDocument({
          student_id: studentId,
          template_id: template.id,
          variables_data: variablesData,
          notes: forceRegenerate
            ? "Regenerated via specific document generation"
            : "Generated via specific document generation",
          created_by,
        });

        results.generatedDocuments.push(document);
      } catch (error) {
        console.error(`Failed to generate document for template ${template.id}:`, error);
        results.errors.push({
          templateId: template.id,
          templateName: template.name,
          error: error.message || "Unknown error",
        });
      }
    }

    // Send notifications asynchronously (non-blocking)
    if (created_by) {
      Promise.resolve()
        .then(async () => {
          // Import notification functions dynamically to avoid circular dependencies
          const { createNotification } = await import("./notification-service.js");
          const {
            createDocumentGenerationSuccessNotification,
            createDocumentGenerationFailureNotification,
          } = await import("../utils/notification-templates.js");

          // Send success notification if documents were generated
          if (results.generatedDocuments.length > 0) {
            try {
              const notificationData = createDocumentGenerationSuccessNotification({
                account_id: created_by,
                studentName: `${student.first_name} ${student.last_name}`,
                documentCount: results.generatedDocuments.length,
                entity_id: studentId,
                action_url: `/fs-manager/fahrschueler/${studentId}/documents`,
              });
              await createNotification(notificationData);
            } catch (notifError) {
              console.error("Failed to send document generation success notification:", notifError);
            }
          }

          // Send failure notifications for each error
          if (results.errors.length > 0) {
            for (const error of results.errors) {
              try {
                const notificationData = createDocumentGenerationFailureNotification({
                  account_id: created_by,
                  studentName: `${student.first_name} ${student.last_name}`,
                  templateName: error.templateName,
                  errorMessage: error.error,
                  entity_id: studentId,
                  action_url: `/fs-manager/fahrschueler/${studentId}/documents`,
                });
                await createNotification(notificationData);
              } catch (notifError) {
                console.error(
                  `Failed to send document generation failure notification for template ${error.templateId}:`,
                  notifError
                );
              }
            }
          }
        })
        .catch(err => {
          console.error("Error in notification processing:", err);
        });
    }

    return results;
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof BadRequestError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.generationFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.generationFailed());
  }
}

export async function getExpiringDocuments(daysAhead: number = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() + daysAhead);

  return prisma.studentDocument.findMany({
    where: {
      expires_at: {
        lte: cutoffDate,
        gte: new Date(),
      },
      status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
    },
    include: {
      student: {
        include: {
          branch: true,
        },
      },
      template: true,
    },
    orderBy: { expires_at: "asc" },
  });
}

export async function exportStudentDocumentData(studentId: string) {
  const documents = await prisma.studentDocument.findMany({
    where: { student_id: studentId },
    include: {
      template: true,
      audit_logs: {
        orderBy: { created_at: "asc" },
      },
    },
    orderBy: { created_at: "desc" },
  });

  return {
    student_id: studentId,
    documents: documents.map(doc => ({
      id: doc.id,
      document_name: doc.document_name,
      document_type: doc.document_type,
      status: doc.status,
      created_at: doc.created_at,
      generated_at: doc.generated_at,
      signed_at: doc.signed_at,
      expires_at: doc.expires_at,
      gdpr_consent_given: doc.gdpr_consent_given,
      gdpr_consent_at: doc.gdpr_consent_at,
      template: {
        name: doc.template.name,
        version: doc.version_used,
      },
      audit_trail: doc.audit_logs,
    })),
    exported_at: new Date(),
  };
}

export async function validateDocumentExists(documentId: string | string[]) {
  if (Array.isArray(documentId)) {
    const documents = await prisma.studentDocument.findMany({
      where: { id: { in: documentId } },
    });

    const foundIds = documents.map(doc => doc.id);
    const missingIds = documentId.filter(id => !foundIds.includes(id));

    if (missingIds.length > 0) {
      throw new NotFoundError(
        `${sm.document.documentNotFound()}: Missing IDs - ${missingIds.join(", ")}`
      );
    }

    return documents;
  } else {
    const document = await prisma.studentDocument.findUnique({
      where: { id: documentId },
    });

    if (!document) {
      throw new NotFoundError(`${sm.document.documentNotFound()}: Missing ID - ${documentId}`);
    }

    return document;
  }
}

export async function validateTemplateExists(templateId: string | string[]) {
  if (Array.isArray(templateId)) {
    const templates = await prisma.documentTemplate.findMany({
      where: { id: { in: templateId } },
    });

    const foundIds = templates.map(t => t.id);
    const missingIds = templateId.filter(id => !foundIds.includes(id));

    if (missingIds.length > 0) {
      throw new NotFoundError(
        `${sm.document.templateNotFound()}: Missing IDs - ${missingIds.join(", ")}`
      );
    }

    return templates;
  } else {
    const template = await prisma.documentTemplate.findUnique({
      where: { id: templateId },
    });

    if (!template) {
      throw new NotFoundError(`${sm.document.templateNotFound()}: Missing ID - ${templateId}`);
    }

    return template;
  }
}

/**
 * Business Logic Helper Functions for Document Signature Requirements
 *
 * These functions provide immutable business logic for document signature requirements.
 * They use the `signature_required` field captured at document generation time, ensuring
 * that changes to template settings don't affect existing document requirements.
 *
 * Key principle: ALL documents where signature_required=true must be signed before
 * students can book appointments, regardless of document type.
 *
 * Example usage:
 *
 * // Check if student can book appointments
 * const { canBook, missingDocuments } = await canStudentBookAppointments(studentId);
 * if (!canBook) {
 *   throw new BadRequestError(`Cannot book appointment: ${missingDocuments.map(d => d.document_type).join(', ')} must be signed`);
 * }
 *
 * // Check if a specific document requires signature
 * const requiresSignature = documentRequiresSignature(document);
 *
 * // Check if document is valid for business operations
 * const isValid = isDocumentValidForBusinessOperations(document);
 */

/**
 * Check if a document requires signature (immutable business rule)
 * Uses the signature_required field captured at generation time, not current template settings
 */
export function documentRequiresSignature(document: { signature_required: boolean }): boolean {
  return document.signature_required;
}

/**
 * Check if a document is properly signed for business operations
 */
export function isDocumentValidForBusinessOperations(document: {
  signature_required: boolean;
  status: StudentDocumentStatus;
  signed_at: Date | null;
  signature_file_id: string | null;
}): boolean {
  if (!document.signature_required) {
    return true; // No signature required
  }

  return (
    document.status === StudentDocumentStatus.SIGNED &&
    document.signed_at !== null &&
    document.signature_file_id !== null
  );
}

/**
 * Get all critical documents that must be signed for a student
 * Uses required_signatures_count logic to correctly handle:
 * - Templates with only drivingSchool placeholders (auto-embedded, no user action needed)
 * - Guardian signatures only required for minors with guardians
 * - Documents already fully signed (completed_signatures_count >= required_signatures_count)
 */
export async function getCriticalUnsignedDocuments(studentId: string) {
  const docs = await prisma.studentDocument.findMany({
    where: {
      student_id: studentId,
      signature_required: true,
      status: { notIn: [StudentDocumentStatus.SIGNED, StudentDocumentStatus.ARCHIVED] },
      deleted_at: null,
      archived_at: null,
    },
    include: {
      template: {
        include: {
          template_versions: {
            where: { is_active: true },
            take: 1,
          },
        },
      },
      student: {
        include: {
          branch: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });

  // Filter to only documents that actually require user signatures
  return docs.filter(doc => {
    let requiredSignaturesCount = 0;
    let completedSignaturesCount = 0;

    // Compute required signatures from template placeholders
    const activeVersion = doc.template?.template_versions?.[0];
    const templateContent = activeVersion?.template_content || doc.template?.template_content;

    const isMinor = calculateIsMinorFromBirthday(doc.student?.birthday);
    const hasGuardian1 = isMinor && Boolean(doc.student?.guardian_name);
    const hasGuardian2 = isMinor && Boolean(doc.student?.second_guardian_name);

    if (templateContent) {
      try {
        const placeholders = getAllSignaturePlaceholders(templateContent as any);
        const countedTypes = new Set<string>();

        for (const placeholder of placeholders) {
          if (placeholder.type === "student" && !countedTypes.has("student")) {
            countedTypes.add("student");
            requiredSignaturesCount++;
          } else if (
            (placeholder.type === "guardian1" || placeholder.type === "guardian") &&
            hasGuardian1 &&
            !countedTypes.has("guardian1")
          ) {
            countedTypes.add("guardian1");
            requiredSignaturesCount++;
          } else if (
            placeholder.type === "guardian2" &&
            hasGuardian2 &&
            !countedTypes.has("guardian2")
          ) {
            countedTypes.add("guardian2");
            requiredSignaturesCount++;
          }
          // drivingSchool placeholders are NOT counted - they're auto-embedded
        }
      } catch {
        // If template parsing fails, assume 1 required signature as fallback
        requiredSignaturesCount = 1;
      }
    } else {
      requiredSignaturesCount = 1;
    }

    // No user signatures required (e.g., only drivingSchool placeholders)
    if (requiredSignaturesCount === 0) {
      return false;
    }

    // Count completed signatures
    if (doc.student_signature_file_id) {
      completedSignaturesCount++;
    }
    if (doc.guardian1_signature_file_id) {
      completedSignaturesCount++;
    }
    if (doc.guardian2_signature_file_id) {
      completedSignaturesCount++;
    }
    if (!doc.student_signature_file_id && doc.signature_file_id) {
      completedSignaturesCount++;
    }

    // Only include if signatures are still needed
    return completedSignaturesCount < requiredSignaturesCount;
  });
}

/**
 * Check if student can book appointments (all documents requiring signatures must be signed)
 * This includes ANY document where signature_required is true, regardless of document type
 */
export async function canStudentBookAppointments(studentId: string): Promise<{
  canBook: boolean;
  missingDocuments: Awaited<ReturnType<typeof getCriticalUnsignedDocuments>>;
  message?: string;
}> {
  const unsignedCriticalDocs = await getCriticalUnsignedDocuments(studentId);

  const result = {
    canBook: unsignedCriticalDocs.length === 0,
    missingDocuments: unsignedCriticalDocs,
  };

  if (!result.canBook) {
    const docTypes = unsignedCriticalDocs.map(doc => doc.document_type).join(", ");
    return {
      ...result,
      message: `Student cannot book appointments. Missing signed documents: ${docTypes}`,
    };
  }

  return result;
}

/**
 * Get all documents requiring signature for a student (signed and unsigned)
 */
export async function getStudentDocumentsRequiringSignature(
  studentId: string,
  includeSignedDocuments: boolean = true
) {
  const where: any = {
    student_id: studentId,
    signature_required: true, // Only documents that require signature
    deleted_at: null,
    archived_at: null,
  };

  if (!includeSignedDocuments) {
    where.status = { not: StudentDocumentStatus.SIGNED };
  }

  return prisma.studentDocument.findMany({
    where,
    include: {
      template: true,
      student: {
        include: {
          branch: true,
        },
      },
      pdf_file: true,
      signature_file: true,
    },
    orderBy: {
      created_at: "desc",
    },
  });
}

/**
 * Generate a preview of a document template
 */
export async function generateDocumentTemplatePreview(
  templateId: string,
  options: DocumentTemplatePreviewOptions = {}
): Promise<DocumentTemplatePreviewResult> {
  try {
    // Get the template with active version, falling back to latest version
    const template = await prisma.documentTemplate.findUnique({
      where: { id: templateId },
      include: {
        template_versions: {
          orderBy: { created_at: "desc" },
          take: 1,
        },
      },
    });

    if (!template) {
      throw new NotFoundError(sm.document.templateNotFound());
    }

    // Use live content from editor if provided, otherwise fall back to DB content
    const previewVersion = template.template_versions[0];
    const templateContent =
      options.template_content ?? previewVersion?.template_content ?? template.template_content;

    if (!templateContent) {
      throw new BadRequestError(sm.document.templateNoActiveVersion());
    }

    // Generate sample data for preview using live template variables (if provided) or stored ones
    const storedVariables =
      options.template_variables ?? (template.template_variables as Record<string, any>) ?? {};
    const sampleData = generateSampleDataForTemplate(storedVariables, options.sample_data || {});

    // Render HTML content — for preview, fall back to raw HTML if Handlebars fails
    // (templates may contain syntax like == that Handlebars doesn't support)
    let renderedContent: string;
    if (isHTMLTemplate(templateContent)) {
      try {
        renderedContent = processHTMLTemplate(templateContent as string, sampleData);
      } catch (error) {
        logger.warn(
          "[DocumentPreview] Handlebars HTML processing failed, falling back to raw HTML",
          {
            error: error instanceof Error ? error.message : String(error),
          }
        );
        renderedContent = templateContent as string;
      }
    } else if (validateTipTapJSON(templateContent)) {
      const tipTapDoc = jsonToTipTapDocument(templateContent);
      try {
        renderedContent = processTipTapTemplate(tipTapDoc, sampleData);
      } catch (error) {
        logger.warn(
          "[DocumentPreview] Handlebars TipTap processing failed, falling back to raw HTML",
          {
            error: error instanceof Error ? error.message : String(error),
          }
        );
        renderedContent = convertTipTapToHTML(tipTapDoc);
      }
    } else {
      throw new BadRequestError(sm.custom("document.template_processing_failed"));
    }

    // Get layout configuration for logo support
    const layoutConfig = await getDocumentLayoutConfigService();

    // Check if there's a school signature configured and if the template has drivingSchool placeholders
    // Replace placeholder with actual signature image in HTML before PDF generation
    const hasDrivingSchoolPlaceholder = renderedContent.includes('data-type="drivingSchool"');
    const hasSignatureConfig = layoutConfig?.signature_file_id && layoutConfig?.signature_file?.url;

    if (hasSignatureConfig && hasDrivingSchoolPlaceholder) {
      try {
        // Use AWS SDK directly to fetch the image (avoids HTTP client encoding issues)
        const fileKey = layoutConfig.signature_file!.url;
        const signatureBase64 = await fetchS3ImageAsBase64(fileKey);

        if (!signatureBase64) {
          console.warn(
            "Failed to convert signature to base64 - signature file may not exist in S3"
          );
          throw new Error("Failed to fetch signature from S3");
        }
        const signatureUrl = signatureBase64;

        // Replace the signature placeholder with the actual signature image
        // Use a flexible regex that handles multi-line HTML with attributes in the known TipTap format
        // Match div with signature-placeholder class that contains drivingSchool data-type
        const flexiblePlaceholderRegex =
          /<div(?=[^>]*class="signature-placeholder")(?=[^>]*data-type="drivingSchool")[^>]*>[\s\S]*?<div[^>]*class="signature-label"[^>]*>[\s\S]*?<\/div>\s*<\/div>/gi;

        let matchCount = 0;
        renderedContent = renderedContent.replace(flexiblePlaceholderRegex, match => {
          matchCount++;
          // Extract dimensions from the placeholder
          const widthMatch = match.match(/data-width="(\d+)"/);
          const heightMatch = match.match(/data-height="(\d+)"/);
          const width = widthMatch ? widthMatch[1] : "150";
          const height = heightMatch ? heightMatch[1] : "75";

          // Extract the label if present (use [\s\S]*? to handle multiline HTML)
          const labelMatch = match.match(/<div[^>]*class="signature-label"[^>]*>([\s\S]*?)<\/div>/);
          const label = labelMatch ? labelMatch[1].trim() : "";

          // Replace with signature image and dashed line (always rendered) - add page-break-inside: avoid
          return `
            <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
              ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
              <img src="${signatureUrl}" alt="School Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
              <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
            </div>
          `.trim();
        });

        // If the flexible regex didn't match, try a simpler approach
        if (matchCount === 0) {
          console.warn(
            "Flexible regex did not match any drivingSchool placeholders. Trying simpler pattern..."
          );

          // Simpler regex: just match the outer structure with signature-placeholder class containing drivingSchool
          const simpleRegex =
            /<div\s+class="signature-placeholder"[\s\S]*?data-type="drivingSchool"[\s\S]*?<\/div>\s*<\/div>/gi;

          renderedContent = renderedContent.replace(simpleRegex, match => {
            matchCount++;
            const widthMatch = match.match(/data-width="(\d+)"/);
            const heightMatch = match.match(/data-height="(\d+)"/);
            const width = widthMatch ? widthMatch[1] : "150";
            const height = heightMatch ? heightMatch[1] : "75";
            const labelMatch = match.match(
              /<div[^>]*class="signature-label"[^>]*>([\s\S]*?)<\/div>/
            );
            const label = labelMatch ? labelMatch[1].trim() : "";

            return `
              <div style="width: ${width}px; margin: 20px 0; text-align: center; page-break-inside: avoid;">
                ${label ? `<div style="font-weight: bold; color: #1e40af; margin-bottom: 10px;">${label}</div>` : ""}
                <img src="${signatureUrl}" alt="School Signature" style="width: ${width}px; height: auto; max-height: ${height}px; display: block; margin: 0 auto; line-height: 0;" />
                <div style="color: #94a3b8; font-family: monospace; font-size: 18px; letter-spacing: 2px; margin: -5px 0 0 0; padding: 0; line-height: 1;">________________________</div>
              </div>
            `.trim();
          });
        }

        if (matchCount === 0) {
          console.warn(
            "No drivingSchool signature placeholders were replaced. HTML structure may not match expected pattern."
          );
        } else {
          console.log(`Successfully replaced ${matchCount} drivingSchool signature placeholder(s)`);
        }
      } catch (error) {
        console.error("Failed to inject school signature in HTML:", error);
        // Continue with original HTML if injection fails
      }
    } else if (!hasSignatureConfig && hasDrivingSchoolPlaceholder) {
      console.warn(
        "Template has drivingSchool placeholder but no signature file is configured in layout settings"
      );
    }

    const format = options.format || "pdf";
    const pageSize = options.options?.page_size || "A4";
    const orientation = options.options?.orientation || "portrait";
    const includePageNumbers = options.options?.include_page_numbers ?? true; // Default to true
    const language = options.language || "en";

    if (format === "html") {
      // Generate styled HTML matching PDF structure (logo, margins, enhanced CSS)
      const htmlContent = await generatePreviewHTML(renderedContent, {
        pageSize,
        orientation,
        language,
        layoutConfig,
        includePageNumbers,
      });

      return {
        preview_data: Buffer.from(htmlContent).toString("base64"),
        content_type: "text/html",
      };
    } else {
      // Generate PDF with page numbers and translation support
      const pdfBuffer = await generatePreviewPDF(renderedContent, {
        pageSize,
        orientation,
        includePageNumbers,
        language,
        layoutConfig,
      });

      // For now, return as base64. In future, could implement temporary file storage
      return {
        preview_data: pdfBuffer.toString("base64"),
        content_type: "application/pdf",
      };
    }
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof NotFoundError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`${sm.document.templatePreviewFailed()}: ${error.message}`);
    }
    throw new BadRequestError(sm.document.templatePreviewFailed());
  }
}
