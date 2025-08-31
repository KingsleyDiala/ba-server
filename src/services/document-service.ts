import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import prisma from "../prismaClient.js";
import { BadRequestError, NotFoundError } from "../middleware/appError.js";
import { env } from "../config/env.js";
import { uploadFileService } from "./db/fahrschule/files-service.js";
import { createAuditLogService } from "./db/auth/session-service.js";
import { getPuppeteerBrowser } from "../utils/puppeteer-browser.js";
import { createServiceMessages } from "../utils/service-translation-helper.js";
import ejs from "ejs";
import {
  DocumentType,
  DocumentTemplateStatus,
  StudentDocumentStatus,
  DocumentPriority,
  Prisma,
} from "@prisma/client";
import {
  GenerateSpecificDocumentsOptions,
  GenerateSpecificDocumentsResult,
  GetStudentDocumentsFilters,
  GetStudentDocumentsResult,
  DocumentSignatureFileData,
} from "../types/services/document-service.js";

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
  template_content: string;
  template_variables?: Prisma.InputJsonValue;
  version: string;
  is_required?: boolean;
  legal_basis?: string;
  retention_period_days?: number;
  auto_generate?: boolean;
  requires_signature?: boolean;
  priority?: DocumentPriority;
  branch_id?: string;
  applicable_classes?: string[];
}

export interface UpdateDocumentTemplateData {
  name?: string;
  description?: string;
  template_content?: string;
  template_variables?: Prisma.InputJsonValue;
  version?: string;
  status?: DocumentTemplateStatus;
  is_required?: boolean;
  legal_basis?: string;
  retention_period_days?: number;
  auto_generate?: boolean;
  requires_signature?: boolean;
  priority?: DocumentPriority;
  applicable_classes?: string[];
}

export interface GenerateDocumentData {
  student_id: string;
  template_id: string;
  variables_data: Prisma.InputJsonValue;
  notes?: string;
}

/**
 * Document Template Management
 */
export async function createDocumentTemplate(data: CreateDocumentTemplateData, account_id: string) {
  try {
    const template = await prisma.documentTemplate.create({
      data: {
        name: data.name,
        description: data.description,
        document_type: data.document_type,
        template_content: data.template_content,
        template_variables: data.template_variables || {},
        version: data.version,
        status: DocumentTemplateStatus.ACTIVE,
        is_required: data.is_required || false,
        legal_basis: data.legal_basis,
        retention_period_days: data.retention_period_days || 3650,
        auto_generate: data.auto_generate || false,
        requires_signature: data.requires_signature || false,
        priority: data.priority || "MEDIUM",
        branch_id: data.branch_id,
        template_versions: {
          create: {
            version: data.version,
            template_content: data.template_content,
            template_variables: data.template_variables || {},
            is_active: true,
          },
        },
        applicable_classes: data.applicable_classes || [],
      },
      include: {
        branch: true,
        template_versions: true,
      },
    });

    // Create audit log using existing service
    await createAuditLogService({
      account_id,
      action: "CREATE_DOCUMENT_TEMPLATE",
      entity: "DocumentTemplate",
      entity_id: template.id,
      new_values: {
        name: data.name,
        document_type: data.document_type,
        version: data.version,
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

export async function updateDocumentTemplate(
  id: string,
  data: UpdateDocumentTemplateData,
  account_id: string
) {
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
        status: data.status,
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
                is_active: true,
              },
            }
          : undefined,
        applicable_classes: data.applicable_classes || undefined,
      },
      include: {
        branch: true,
        template_versions: true,
      },
    });

    // Create audit log using existing service
    await createAuditLogService({
      account_id,
      action: "UPDATE_DOCUMENT_TEMPLATE",
      entity: "DocumentTemplate",
      entity_id: template.id,
      old_values: { version: existingTemplate.version },
      new_values: { version: template.version, updated_fields: Object.keys(data) },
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
  branch_id?: string;
  document_type?: DocumentType;
  status?: DocumentTemplateStatus;
  is_required?: boolean;
  page?: number;
  limit?: number;
}) {
  const page = filters?.page || 1;
  const limit = Math.min(filters?.limit || 20, 100);
  const skip = (page - 1) * limit;

  const where: Prisma.DocumentTemplateWhereInput = {};
  if (filters?.branch_id) where.branch_id = filters.branch_id;
  if (filters?.document_type) where.document_type = filters.document_type;
  if (filters?.status) where.status = filters.status;
  if (typeof filters?.is_required === "boolean") where.is_required = filters.is_required;

  const [templates, total] = await Promise.all([
    prisma.documentTemplate.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: "desc" },
      include: {
        branch: true,
        template_versions: {
          where: { is_active: true },
          take: 1,
        },
        _count: {
          select: { student_documents: true },
        },
      },
    }),
    prisma.documentTemplate.count({ where }),
  ]);

  return {
    templates,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}

export async function deleteDocumentTemplate(id: string, account_id: string) {
  try {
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
        archived_at: new Date(),
      },
    });

    // Create audit log using existing service
    await createAuditLogService({
      account_id,
      action: "DELETE_DOCUMENT_TEMPLATE",
      entity: "DocumentTemplate",
      entity_id: id,
      new_values: { status: DocumentTemplateStatus.ARCHIVED },
    });

    return { success: true };
  } catch (error) {
    if (error instanceof BadRequestError) {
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
export async function generateStudentDocument(data: GenerateDocumentData, account_id: string) {
  try {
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
          user: true,
          branch: true,
        },
      }),
    ]);

    if (!template) {
      throw new NotFoundError(sm.document.templateNotFound());
    }
    if (!student) {
      throw new NotFoundError(sm.document.studentNotFound());
    }

    const activeVersion = template.template_versions[0];
    if (!activeVersion) {
      throw new BadRequestError(sm.document.noActiveTemplateVersion());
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
      throw new BadRequestError(sm.document.activeDocumentExists());
    }

    // Merge template variables with provided data
    const templateVariables = {
      ...((activeVersion.template_variables as Record<string, any>) || {}),
      ...((data.variables_data as Record<string, any>) || {}),
      student: {
        first_name: student.user.first_name,
        last_name: student.user.last_name,
        email: student.user.email,
        address: student.address,
        city: student.city,
        postcode: student.postcode,
        phone: student.user.phone,
      },
      branch: {
        name: student.branch?.name,
        address: student.branch?.address,
        city: student.branch?.city,
        // Note: Branch model doesn't have phone/email fields
        // phone: student.branch?.phone,
        // email: student.branch?.email,
      },
      document: {
        date: new Date().toLocaleDateString("de-DE"),
        type: template.document_type,
      },
    };

    // Render HTML content
    const renderedContent = ejs.render(activeVersion.template_content, templateVariables);

    // Generate PDF using existing Puppeteer infrastructure
    const pdfBuffer = await generateDocumentPDF(renderedContent);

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

    // Calculate expiry date
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + template.retention_period_days);

    // Create student document record
    const studentDocument = await prisma.studentDocument.create({
      data: {
        student_id: data.student_id,
        template_id: data.template_id,
        document_name: `${template.name} - ${student.user.first_name} ${student.user.last_name}`,
        document_type: template.document_type,
        status: StudentDocumentStatus.GENERATED,
        variables_data: templateVariables,
        generated_at: new Date(),
        expires_at: expiresAt,
        pdf_file_id: fileRecord.id,
        version_used: activeVersion.version,
        notes: data.notes,
        gdpr_consent_given: true,
        gdpr_consent_at: new Date(),
      },
      include: {
        student: {
          include: {
            user: true,
            branch: true,
          },
        },
        template: true,
        pdf_file: true,
      },
    });

    // Create audit log using existing service
    await createAuditLogService({
      account_id,
      action: "GENERATE_DOCUMENT",
      entity: "StudentDocument",
      entity_id: studentDocument.id,
      new_values: {
        student_id: data.student_id,
        template_id: data.template_id,
        document_type: template.document_type,
        status: StudentDocumentStatus.GENERATED,
      },
    });

    return studentDocument;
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

export async function signStudentDocument(
  documentId: string,
  signatureFile: DocumentSignatureFileData,
  account_id: string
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
            user: true,
            branch: true,
          },
        },
        template: true,
        pdf_file: true,
        signature_file: true,
      },
    });

    // Create audit log using existing service
    await createAuditLogService({
      account_id,
      action: "SIGN_DOCUMENT",
      entity: "StudentDocument",
      entity_id: documentId,
      old_values: { status: StudentDocumentStatus.GENERATED },
      new_values: { status: StudentDocumentStatus.SIGNED, signed_at: new Date() },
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
  filters?: GetStudentDocumentsFilters
): Promise<GetStudentDocumentsResult> {
  const page = filters?.page || 1;
  const limit = Math.min(filters?.limit || 20, 100);
  const skip = (page - 1) * limit;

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

  const [documents, total] = await Promise.all([
    prisma.studentDocument.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: "desc" },
      include: {
        student: {
          include: {
            user: true,
            branch: true,
          },
        },
        template: true,
        pdf_file: true,
        signature_file: true,
      },
    }),
    prisma.studentDocument.count({ where }),
  ]);

  return {
    documents,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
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

export async function autoGenerateDocumentsForStudent(studentId: string, account_id: string) {
  try {
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        user: true,
        branch: true,
        classes: true,
      },
    });

    if (!student) {
      throw new NotFoundError(sm.document.studentNotFound());
    }

    // Get auto-generate templates for student's branch and classes
    const templates = await prisma.documentTemplate.findMany({
      where: {
        auto_generate: true,
        status: DocumentTemplateStatus.ACTIVE,
        OR: [
          { branch_id: student.branch_id },
          { branch_id: null }, // Global templates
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
          const document = await generateStudentDocument(
            {
              student_id: studentId,
              template_id: template.id,
              variables_data: {}, // Use default template variables
              notes: sm.document.autoGeneratedNote(),
            },
            account_id
          );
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
  account_id: string,
  options: GenerateSpecificDocumentsOptions = {}
): Promise<GenerateSpecificDocumentsResult> {
  try {
    const { skipExisting = true, forceRegenerate = false, customVariables = {} } = options;

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        user: true,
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

        const document = await generateStudentDocument(
          {
            student_id: studentId,
            template_id: template.id,
            variables_data: variablesData,
            notes: forceRegenerate
              ? "Regenerated via specific document generation"
              : "Generated via specific document generation",
          },
          account_id
        );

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
          user: true,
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
      pdf_file: true,
      signature_file: true,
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

/**
 * Generate PDF using existing Puppeteer infrastructure
 */
async function generateDocumentPDF(htmlContent: string): Promise<Buffer> {
  // Use the same PDF generation pattern as invoice service
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  await page.setContent(htmlContent, { waitUntil: "networkidle0" });

  const pdfBuffer = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
  });

  await page.close();

  return Buffer.from(pdfBuffer);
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
