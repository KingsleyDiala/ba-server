import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import prisma from "../prismaClient.js";
import { BadRequestError, NotFoundError } from "../middleware/appError.js";
import { env } from "../config/env.js";
import { uploadFileService } from "./db/fahrschule/files-service.js";
import { getPuppeteerBrowser } from "../utils/puppeteer-browser.js";
import { createServiceMessages } from "../utils/service-translation-helper.js";
import Handlebars from "handlebars";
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
  DocumentSignatureFileData,
  DocumentTemplatePreviewOptions,
  DocumentTemplatePreviewResult,
  PageSize,
  PageOrientation,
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
}

/**
 * TipTap JSON Processing with Handlebars
 */

// TipTap JSON node types
interface TipTapNode {
  type: string;
  attrs?: Record<string, any>;
  content?: TipTapNode[];
  marks?: Array<{
    type: string;
    attrs?: Record<string, any>;
  }>;
  text?: string;
}

interface TipTapDocument {
  type: "doc";
  content: TipTapNode[];
}

/**
 * Convert TipTap JSON to HTML string while preserving Handlebars placeholders
 */
function convertTipTapToHTML(node: TipTapNode): string {
  if (node.text) {
    // Handle text nodes - preserve any Handlebars syntax
    let text = node.text;

    // Apply marks (formatting) if they exist
    if (node.marks) {
      node.marks.forEach(mark => {
        switch (mark.type) {
          case "bold":
            text = `<strong>${text}</strong>`;
            break;
          case "italic":
            text = `<em>${text}</em>`;
            break;
          case "underline":
            text = `<u>${text}</u>`;
            break;
          case "strike":
            text = `<s>${text}</s>`;
            break;
          case "code":
            text = `<code>${text}</code>`;
            break;
          case "link":
            const href = mark.attrs?.href || "#";
            const target = mark.attrs?.target ? ` target="${mark.attrs.target}"` : "";
            text = `<a href="${href}"${target}>${text}</a>`;
            break;
        }
      });
    }

    return text;
  }

  if (!node.content || node.content.length === 0) {
    return "";
  }

  const contentHTML = node.content.map(convertTipTapToHTML).join("");

  // Handle different node types
  switch (node.type) {
    case "doc":
      return contentHTML;
    case "paragraph":
      return `<p>${contentHTML}</p>`;
    case "heading":
      const level = node.attrs?.level || 1;
      return `<h${level}>${contentHTML}</h${level}>`;
    case "bulletList":
      return `<ul>${contentHTML}</ul>`;
    case "orderedList":
      const start = node.attrs?.start ? ` start="${node.attrs.start}"` : "";
      return `<ol${start}>${contentHTML}</ol>`;
    case "listItem":
      return `<li>${contentHTML}</li>`;
    case "blockquote":
      return `<blockquote>${contentHTML}</blockquote>`;
    case "codeBlock":
      const language = node.attrs?.language || "";
      const className = language ? ` class="language-${language}"` : "";
      return `<pre><code${className}>${contentHTML}</code></pre>`;
    case "hardBreak":
      return "<br>";
    case "horizontalRule":
      return "<hr>";
    case "table":
      return `<table>${contentHTML}</table>`;
    case "tableRow":
      return `<tr>${contentHTML}</tr>`;
    case "tableCell":
      const colspan = node.attrs?.colspan > 1 ? ` colspan="${node.attrs.colspan}"` : "";
      const rowspan = node.attrs?.rowspan > 1 ? ` rowspan="${node.attrs.rowspan}"` : "";
      return `<td${colspan}${rowspan}>${contentHTML}</td>`;
    case "tableHeader":
      const headerColspan = node.attrs?.colspan > 1 ? ` colspan="${node.attrs.colspan}"` : "";
      const headerRowspan = node.attrs?.rowspan > 1 ? ` rowspan="${node.attrs.rowspan}"` : "";
      return `<th${headerColspan}${headerRowspan}>${contentHTML}</th>`;
    default:
      // For unknown node types, just return the content
      return contentHTML;
  }
}

/**
 * Clean malformed Handlebars syntax from HTML template
 */
function cleanMalformedHandlebarsSyntax(htmlTemplate: string): string {
  let cleanedTemplate = htmlTemplate;

  // First, protect valid Handlebars variables
  const validHandlebarsPattern = /\{\{[a-zA-Z_][a-zA-Z0-9_.]*\}\}/g;
  const validHandlebars = [];
  let index = 0;

  cleanedTemplate = cleanedTemplate.replace(validHandlebarsPattern, match => {
    validHandlebars.push(match);
    return `__VALID_HANDLEBARS_${index++}__`;
  });

  // Pattern 1: {{<tag>variable_name</tag>}} -> extract variable_name
  cleanedTemplate = cleanedTemplate.replace(
    /\{\{<[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<\/[^>]+>\}\}/g,
    (_, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 2: {{</tag><tag>variable_name</tag>}} -> extract variable_name
  cleanedTemplate = cleanedTemplate.replace(
    /\{\{<\/[^>]+><[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<\/[^>]+>\}\}/g,
    (_, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 3: <strong>{{</strong><strong><a href="...">variable</a></strong><strong>}}</strong>
  cleanedTemplate = cleanedTemplate.replace(
    /<(strong|em|b|i)>\{\{<\/\1><\1><a[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<\/a><\/\1><\1>\}\}<\/\1>/g,
    (_, _tag, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 4: More general malformed patterns - remove HTML tags from within Handlebars
  cleanedTemplate = cleanedTemplate.replace(
    /\{\{[^}]*<[^>]*>([a-zA-Z_][a-zA-Z0-9_.]*)<[^}]*\}\}/g,
    (_, variableName) => `{{${variableName.trim()}}}`
  );

  // Pattern 5: Clean up remaining malformed Handlebars patterns
  cleanedTemplate = cleanedTemplate.replace(/\{\{[^}]*<[^}]*\}\}/g, "");
  cleanedTemplate = cleanedTemplate.replace(/\{\{[^}]*>[^}]*\}\}/g, "");

  // Restore valid Handlebars
  validHandlebars.forEach((handlebars, i) => {
    cleanedTemplate = cleanedTemplate.replace(`__VALID_HANDLEBARS_${i}__`, handlebars);
  });

  return cleanedTemplate;
}

/**
 * Process TipTap JSON template with Handlebars variables
 */
export function processTipTapTemplate(
  tipTapJson: TipTapDocument | any,
  variables: Record<string, any>
): string {
  try {
    // Convert TipTap JSON to HTML
    const htmlTemplate = convertTipTapToHTML(tipTapJson);

    // Clean malformed Handlebars syntax
    const cleanedTemplate = cleanMalformedHandlebarsSyntax(htmlTemplate);

    // Compile with Handlebars
    const template = Handlebars.compile(cleanedTemplate);

    // Render with variables
    return template(variables);
  } catch (error) {
    // Enhanced error messaging for debugging
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Log additional context for debugging in development
    if (process.env.NODE_ENV === "development") {
      console.error("TipTap Template Processing Error:", {
        error: errorMessage,
        tipTapJson: JSON.stringify(tipTapJson, null, 2),
        variables: JSON.stringify(variables, null, 2),
      });
    }

    throw new BadRequestError(`Failed to process TipTap template: ${errorMessage}`);
  }
}

/**
 * Validate TipTap JSON structure
 */
export function validateTipTapJSON(json: any): json is TipTapDocument {
  return json && typeof json === "object" && json.type === "doc" && Array.isArray(json.content);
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

/**
 * Helper function to get document type descriptions
 */
function getDocumentTypeDescription(type: DocumentType): string {
  const descriptions: Record<DocumentType, string> = {
    AUSBILDUNGSVERTRAG: "Training contract between driving school and student",
    AGB: "General terms and conditions",
    AUSBILDUNGSNACHWEIS: "Training record and progress documentation",
    PRUEFUNGSANTRAG: "Examination application form",
    DATENSCHUTZ: "Data protection and privacy notice",
    EINVERSTAENDNISERKLAERUNG: "Consent declaration",
    KOSTENVORANSCHLAG: "Cost estimate",
    RECHNUNG: "Invoice or bill",
    BESCHEINIGUNG: "Certificate or confirmation",
    SONSTIGES: "Other miscellaneous documents",
  };
  return descriptions[type] || type;
}

/**
 * Generate next version number for a template
 */
async function generateNextVersion(templateName: string, currentVersion?: string): Promise<string> {
  try {
    // Find existing templates with similar names to get version pattern
    const existingTemplates = await prisma.documentTemplate.findMany({
      where: {
        name: {
          contains: templateName,
          mode: "insensitive",
        },
      },
      select: {
        version: true,
      },
      orderBy: {
        created_at: "desc",
      },
    });

    if (existingTemplates.length === 0) {
      return "1.0";
    }

    // If currentVersion is provided, increment it
    if (currentVersion) {
      const versionMatch = currentVersion.match(/^(\d+)\.(\d+)$/);
      if (versionMatch) {
        const major = parseInt(versionMatch[1]);
        const minor = parseInt(versionMatch[2]);
        return `${major}.${minor + 1}`;
      }
    }

    // Find highest version number
    let highestMajor = 0;
    let highestMinor = 0;

    existingTemplates.forEach(template => {
      const versionMatch = template.version.match(/^(\d+)\.(\d+)$/);
      if (versionMatch) {
        const major = parseInt(versionMatch[1]);
        const minor = parseInt(versionMatch[2]);

        if (major > highestMajor || (major === highestMajor && minor > highestMinor)) {
          highestMajor = major;
          highestMinor = minor;
        }
      }
    });

    // Increment minor version
    return `${highestMajor}.${highestMinor + 1}`;
  } catch (error) {
    console.error("Error generating version:", error);
    return "1.0"; // Fallback to default version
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

    // Render HTML content using TipTap with Handlebars
    let renderedContent: string;

    // Validate and process TipTap JSON
    if (!validateTipTapJSON(activeVersion.template_content)) {
      throw new BadRequestError("Invalid TipTap JSON template format");
    }

    try {
      renderedContent = processTipTapTemplate(
        activeVersion.template_content as TipTapDocument,
        templateVariables
      );
    } catch (templateError) {
      throw new BadRequestError(`Template processing failed: ${templateError.message}`);
    }

    // Generate PDF using existing Puppeteer infrastructure
    // Use student's preferred language or default to English
    const userLanguage = (student.user as any)?.language || "en";
    const pdfBuffer = await generateDocumentPDF(renderedContent, userLanguage);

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
        created_by: data.created_by,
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
            user: true,
            branch: true,
          },
        },
        template: true,
        pdf_file: true,
        signature_file: true,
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

export async function getStudentDocuments(filters?: GetStudentDocumentsFilters) {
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

  const documents = await prisma.studentDocument.findMany({
    where,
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
  });

  return documents;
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

export async function autoGenerateDocumentsForStudent(studentId: string, createdBy?: string) {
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
async function generateDocumentPDF(htmlContent: string, language: string = "en"): Promise<Buffer> {
  // Use the same PDF generation pattern as invoice service
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  // Get localized page text
  const pageText = getPageText(language);

  // Wrap content with proper HTML structure for page numbers
  const fullHtmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        @page {
          margin: 60px 20px 40px 20px;
        }
        body {
          font-family: Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
        }
        .document-content {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="document-content">
        ${htmlContent}
      </div>
    </body>
    </html>
  `;

  await page.setContent(fullHtmlContent, { waitUntil: "networkidle0" });

  const pdfBuffer = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "60px", right: "20px", bottom: "40px", left: "20px" },
    displayHeaderFooter: true,
    headerTemplate: '<div style="font-size: 10px;"></div>',
    footerTemplate: `<div style="font-size: 10px; color: #666; width: 100%; text-align: right; padding-right: 20px;">${pageText} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`,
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
      renderedContent = processTipTapTemplate(templateContent as TipTapDocument, sampleData);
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
              font-size: 72px;
              font-weight: 900;
              color: rgba(255, 0, 0, 0.1);
              z-index: -1;
              pointer-events: none;
              user-select: none;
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

/**
 * Generate sample data for template variables
 */
function generateSampleDataForTemplate(
  templateVariables: Record<string, any>,
  userSampleData: Record<string, any>
): Record<string, any> {
  let sampleData: Record<string, any> = {};

  // Step 1: If user provides sample data, use it (highest priority)
  if (userSampleData && Object.keys(userSampleData).length > 0) {
    sampleData = { ...userSampleData };
  }
  // Step 2: If no user sample data but template has stored sample data, use template's data
  else if (templateVariables && Object.keys(templateVariables).length > 0) {
    sampleData = { ...templateVariables };
  }
  // Step 3: If neither exists, return empty object (template will render as-is)

  // Always ensure document metadata is available for basic functionality
  sampleData.document = {
    id: `DOC-${Date.now()}`, // Generate a document ID for template use
    generated_date: new Date().toLocaleDateString("de-DE"),
    generated_time: new Date().toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    ...sampleData.document, // Allow override of document metadata
  };

  return sampleData;
}

/**
 * Generate PDF for preview with custom options
 */
async function generatePreviewPDF(
  htmlContent: string,
  options: {
    pageSize: PageSize;
    orientation: PageOrientation;
    includePageNumbers?: boolean;
    language?: string;
  }
): Promise<Buffer> {
  const browser = await getPuppeteerBrowser();
  const page = await browser.newPage();

  // Get translation for preview watermark
  const language = options.language || "en";
  const previewText = getPreviewText(language);
  const pageText = getPageText(language);

  // Set enhanced HTML content with proper styling and page numbers
  const styledHtmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Document Preview</title>
      <style>
        @page { 
          size: ${options.pageSize} ${options.orientation}; 
          margin: 60px 20px ${options.includePageNumbers ? "40px" : "20px"} 20px;
        }
        body { 
          font-family: Arial, sans-serif; 
          line-height: 1.6; 
          color: #333; 
          margin: 0;
          padding: 0;
        }
        .preview-watermark {
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-45deg);
          font-size: 72px;
          color: rgba(255, 0, 0, 0.1);
          z-index: -1;
          pointer-events: none;
          user-select: none;
        }
        .document-content {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="preview-watermark">${previewText}</div>
      <div class="document-content">
        ${htmlContent}
      </div>
    </body>
    </html>
  `;

  await page.setContent(styledHtmlContent, { waitUntil: "networkidle0" });

  const pdfBuffer = await page.pdf({
    format: options.pageSize,
    landscape: options.orientation === "landscape",
    printBackground: true,
    margin: {
      top: "60px",
      right: "20px",
      bottom: options.includePageNumbers ? "40px" : "20px",
      left: "20px",
    },
    displayHeaderFooter: Boolean(options.includePageNumbers),
    headerTemplate: '<div style="font-size: 10px;"></div>',
    footerTemplate: options.includePageNumbers
      ? `<div style="font-size: 10px; color: #666; width: 100%; text-align: right; padding-right: 20px;">${pageText} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`
      : '<div style="font-size: 10px;"></div>',
  });

  await page.close();

  return Buffer.from(pdfBuffer);
}

/**
 * Get localized preview watermark text
 */
function getPreviewText(language: string): string {
  const translations: Record<string, string> = {
    en: "PREVIEW",
    de: "VORSCHAU",
    fr: "APERÇU",
    es: "VISTA PREVIA",
    it: "ANTEPRIMA",
    pt: "VISUALIZAÇÃO",
    nl: "VOORBEELD",
    pl: "PODGLĄD",
    ru: "ПРЕДПРОСМОТР",
    ja: "プレビュー",
    ko: "미리보기",
    zh: "预览",
  };

  return translations[language] || translations["en"];
}

/**
 * Get localized page text
 */
function getPageText(language: string): string {
  const translations: Record<string, string> = {
    en: "Page",
    de: "Seite",
    fr: "Page",
    es: "Página",
    it: "Pagina",
    pt: "Página",
    nl: "Pagina",
    pl: "Strona",
    ru: "Страница",
    ja: "ページ",
    ko: "페이지",
    zh: "页面",
  };

  return translations[language] || translations["en"];
}
