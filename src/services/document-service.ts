import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import prisma from "../prismaClient.js";
import { BadRequestError, NotFoundError } from "../middleware/appError.js";
import { env } from "../config/env.js";
import { uploadFileService } from "./db/fahrschule/files-service.js";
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
} from "../types/services/document-service.js";

// Import utility functions
import {
  validateTipTapJSON,
  processTipTapTemplate,
  jsonToTipTapDocument,
} from "../utils/tiptap-utils.js";
import { generateDocumentPDF, generatePreviewPDF } from "../utils/pdf-generator.js";
import { getPreviewText } from "../utils/document-translations.js";
import {
  generateNextVersion,
  generateSampleDataForTemplate,
  getDocumentTypeDescription,
  getDocumentTypeLabel,
} from "../utils/template-utils.js";
import { formatDate } from "../utils/format-date.js";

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
function getDataschutzVariables(student: Student & { branch: Branch }, documentId: string) {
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
      // Additional branch fields that might be useful
      is_active: branch.is_active || false,
    },
    // Branch information (kept for backward compatibility)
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
      address: student.address || "",
      city: student.city || "",
      postcode: student.postcode || "",
    },
    privacy: {
      // Use branch information as privacy authority
      authority_city: branch.city || "",
      authority_address: branch.address || "",
      authority_postcode: branch.postcode || "",
      authority_website: "https://www.baden-wuerttemberg.datenschutz.de",
      supervisory_authority: `Landesbeauftragte für Datenschutz und Informationsfreiheit ${branch.city || ""}`,
    },
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
  };
}

/**
 * Get AGB (Terms & Conditions) dynamic variables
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
  };
  document: {
    id: string;
    generated_date: string;
  };
} {
  return {
    branch: {
      city: student.branch.city,
      name: student.branch.name,
      address: student.branch.address,
      postcode: student.branch.postcode,
    },
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
  };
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
      throw new BadRequestError(`Failed to fetch template dependencies: ${error.message}`);
    }
    throw new BadRequestError("Failed to fetch template dependencies");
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

  if (filters?.document_type) where.document_type = filters.document_type;
  if (filters?.status) where.status = filters.status;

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
        notes: data.notes,
        created_by: data.created_by,
      },
    });

    // Step 2: Generate template variables using the document ID
    let templateVariables: Record<string, any>;

    // Use document type specific variable generators
    if (template.document_type === DocumentType.DATENSCHUTZ) {
      templateVariables = {
        ...getDataschutzVariables(student, initialDocument.id),
        ...((activeVersion.template_variables as Record<string, any>) || {}),
        ...((data.variables_data as Record<string, any>) || {}),
      };
    } else if (template.document_type === DocumentType.AGB) {
      templateVariables = {
        ...getAGBVariables(student, initialDocument.id),
        ...((activeVersion.template_variables as Record<string, any>) || {}),
        ...((data.variables_data as Record<string, any>) || {}),
      };
    } else {
      // Clean up the created document since we can't process this document type
      await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
      throw new BadRequestError(
        localizedSm.document.documentTypeNotConfigured(template.document_type)
      );
    }

    // Render HTML content using TipTap with Handlebars
    let renderedContent: string;

    // Validate and process TipTap JSON
    if (!validateTipTapJSON(activeVersion.template_content)) {
      throw new BadRequestError("Invalid TipTap JSON template format");
    }

    try {
      const tipTapDoc = jsonToTipTapDocument(activeVersion.template_content);
      renderedContent = processTipTapTemplate(tipTapDoc, templateVariables);
    } catch (templateError) {
      // Clean up the created document on template processing failure
      await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
      throw new BadRequestError(
        `${localizedSm.document.generationFailed()}: Template processing failed - ${templateError.message}`
      );
    }

    // Step 3: Generate PDF and upload to S3
    try {
      // Generate PDF using existing Puppeteer infrastructure
      // Use German as default language for documents
      const pdfBuffer = await generateDocumentPDF(renderedContent, "de");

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
    } catch (pdfError) {
      // Clean up the created document on PDF generation/upload failure
      await prisma.studentDocument.delete({ where: { id: initialDocument.id } });
      throw new BadRequestError(
        `${localizedSm.document.generationFailed()}: PDF generation failed - ${pdfError.message}`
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

export async function signStudentDocument(
  documentId: string,
  signatureFile: DocumentSignatureFileData
) {
  try {
    const document = await prisma.studentDocument.findUnique({
      where: { id: documentId },
      include: { template: true },
    });

    if (!document) {
      throw new NotFoundError(sm.document.documentNotFound());
    }

    if (document.status !== StudentDocumentStatus.GENERATED) {
      throw new BadRequestError(sm.document.mustBeGeneratedToSign());
    }

    // Upload signature using existing file service
    const { fileRecord: signatureFileRecord } = await uploadFileService({
      file: signatureFile,
      bucket: env.AWS_S3_PRIVATE_BUCKET_NAME!,
    });

    // Update document status
    const updatedDocument = await prisma.studentDocument.update({
      where: { id: documentId },
      data: {
        status: StudentDocumentStatus.SIGNED,
        signed_at: new Date(),
        signature_file_id: signatureFileRecord.id,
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

    return updatedDocument;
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

export async function getStudentDocuments(
  filters?: GetStudentDocumentsFilters,
  language: string = "en"
): Promise<GetStudentDocumentsWithTypesResult> {
  const where: Prisma.StudentDocumentWhereInput = {};
  if (filters?.student_id) where.student_id = filters.student_id;
  if (filters?.template_id) where.template_id = filters.template_id;
  if (filters?.document_type) where.document_type = filters.document_type;
  if (filters?.status) where.status = filters.status;
  if (filters?.branch_id) {
    where.student = { branch_id: filters.branch_id };
  }
  if (filters?.created_from || filters?.created_to) {
    where.created_at = {};
    if (filters.created_from) where.created_at.gte = filters.created_from;
    if (filters.created_to) where.created_at.lte = filters.created_to;
  }
  if (filters?.expires_from || filters?.expires_to) {
    where.expires_at = {};
    if (filters.expires_from) where.expires_at.gte = filters.expires_from;
    if (filters.expires_to) where.expires_at.lte = filters.expires_to;
  }

  // Get both documents and all available document types
  const [documents, allDocumentTypes] = await Promise.all([
    prisma.studentDocument.findMany({
      where,
      orderBy: { created_at: "desc" },
      include: {
        student: {
          include: {
            branch: true,
          },
        },
        template: true,
      },
    }),
    // Get all document types with their descriptions
    Promise.resolve(
      Object.values(DocumentType)
        .filter(type => type !== DocumentType.RECHNUNG && type !== DocumentType.SONSTIGES)
        .map(type => ({
          value: type,
          label: getDocumentTypeLabel(type, language),
          description: getDocumentTypeDescription(type, language),
        }))
    ),
  ]);

  return {
    documents,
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
      } catch (error) {
        console.error(`Failed to auto-generate document for template ${template.id}:`, error);
        // Continue with other templates
      }
    }

    return generatedDocuments;
  } catch (error) {
    if (error instanceof NotFoundError) {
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
      throw new BadRequestError("No valid templates found for the provided IDs");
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
        // Check if document already exists
        const existingDocument = await prisma.studentDocument.findFirst({
          where: {
            student_id: studentId,
            template_id: template.id,
            status: { in: [StudentDocumentStatus.GENERATED, StudentDocumentStatus.SIGNED] },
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

        // Generate the document with custom variables if provided
        const templateVariables = (template.template_variables as Record<string, any>) || {};
        const variablesData = {
          ...templateVariables,
          ...customVariables,
        };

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

    return results;
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof BadRequestError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new BadRequestError(`Document generation failed: ${error.message}`);
    }
    throw new BadRequestError("Document generation failed");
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
 * Generate a preview of a document template
 */
export async function generateDocumentTemplatePreview(
  templateId: string,
  options: DocumentTemplatePreviewOptions = {}
): Promise<DocumentTemplatePreviewResult> {
  try {
    // Get the template
    const template = await prisma.documentTemplate.findUnique({
      where: { id: templateId },
      include: {
        template_versions: {
          where: { is_active: true },
          take: 1,
          orderBy: { created_at: "desc" },
        },
      },
    });

    if (!template) {
      throw new NotFoundError(sm.document.templateNotFound());
    }

    const activeVersion = template.template_versions[0];
    if (!activeVersion) {
      throw new BadRequestError(sm.document.templateNoActiveVersion());
    }

    // Generate sample data using template's stored variables from active version
    const templateStoredData = (activeVersion.template_variables as Record<string, any>) || {};
    const sampleData = generateSampleDataForTemplate(templateStoredData, options.sample_data || {});

    // Process TipTap JSON template content
    const templateContent = activeVersion.template_content;

    // Validate and process TipTap JSON
    if (!validateTipTapJSON(templateContent)) {
      throw new BadRequestError("Invalid TipTap JSON template format");
    }

    // Render HTML content using TipTap with Handlebars
    let renderedContent: string;
    try {
      const tipTapDoc = jsonToTipTapDocument(templateContent);
      renderedContent = processTipTapTemplate(tipTapDoc, sampleData);
    } catch (templateError) {
      throw new BadRequestError(`Template processing failed: ${templateError.message}`);
    }

    const format = options.format || "pdf";
    const pageSize = options.options?.page_size || "A4";
    const orientation = options.options?.orientation || "portrait";
    const includePageNumbers = options.options?.include_page_numbers ?? true; // Default to true
    const language = options.language || "en";

    if (format === "html") {
      // Get localized preview text
      const previewText = getPreviewText(language);

      // Return HTML content as base64
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <title>Document Preview</title>
          <style>
            @page { 
              size: ${pageSize} ${orientation}; 
              margin: 20px; 
            }
            body { 
              font-family: Arial, sans-serif; 
              line-height: 1.6; 
              color: #333; 
              position: relative;
            }
            .preview-watermark {
              position: fixed;
              top: 50%;
              left: 50%;
              transform: translate(-50%, -50%) rotate(-45deg);
              font-size: 84px;
              font-weight: 900;
              color: rgba(255, 0, 0, 0.25);
              z-index: -1;
              pointer-events: none;
              user-select: none;
              text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.1);
            }
          </style>
        </head>
        <body>
          <div class="preview-watermark">${previewText}</div>
          ${renderedContent}
        </body>
        </html>
      `;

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
