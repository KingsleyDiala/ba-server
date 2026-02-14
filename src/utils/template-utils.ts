import prisma from "../prismaClient.js";
import { DocumentType } from "@prisma/client";

/**
 * Template Utility Functions
 * Helper functions for document template management
 */

/**
 * Helper function to get document type descriptions
 */
export function getDocumentTypeDescription(type: DocumentType, language: string = "en"): string {
  const descriptions: Record<string, Record<DocumentType, string>> = {
    en: {
      TRAINING_CONTRACT: "Training contract between driving school and student",
      TERMS_AND_CONDITIONS: "General terms and conditions",
      TRAINING_CERTIFICATE: "Training record and progress documentation",
      EXAM_APPLICATION: "Examination application form",
      DATA_PROTECTION: "Data protection and privacy notice",
      CONSENT_FORM: "Consent declaration",
      COST_ESTIMATE: "Cost estimate",
      CERTIFICATE: "Certificate or confirmation",
      EXCUSE_LETTER: "Excuse letter for appointments",
      AUSBILDUNGSNACHWEIS: "Training record for transfer students",
      OTHER: "Other miscellaneous documents",
    },
    de: {
      TRAINING_CONTRACT: "Ausbildungsvertrag zwischen Fahrschule und Schüler",
      TERMS_AND_CONDITIONS: "Allgemeine Geschäftsbedingungen",
      TRAINING_CERTIFICATE: "Ausbildungsnachweis und Fortschrittsdokumentation",
      EXAM_APPLICATION: "Prüfungsantrag",
      DATA_PROTECTION: "Datenschutzerklärung",
      CONSENT_FORM: "Einverständniserklärung",
      COST_ESTIMATE: "Kostenvoranschlag",
      CERTIFICATE: "Bescheinigung oder Bestätigung",
      EXCUSE_LETTER: "Entschuldigungsschreiben für Termine",
      AUSBILDUNGSNACHWEIS: "Ausbildungsnachweis für Fahrschulwechsel",
      OTHER: "Sonstige Dokumente",
    },
  };

  return descriptions[language]?.[type] || descriptions["en"][type] || type;
}

/**
 * Helper function to get localized document type labels
 */
export function getDocumentTypeLabel(type: DocumentType, language: string = "en"): string {
  const labels: Record<string, Record<DocumentType, string>> = {
    en: {
      TRAINING_CONTRACT: "Training Contract",
      TERMS_AND_CONDITIONS: "Terms and Conditions",
      TRAINING_CERTIFICATE: "Training Record",
      EXAM_APPLICATION: "Exam Application",
      DATA_PROTECTION: "Data Protection Notice",
      CONSENT_FORM: "Consent Declaration",
      COST_ESTIMATE: "Cost Estimate",
      CERTIFICATE: "Certificate",
      EXCUSE_LETTER: "Excuse Letter",
      AUSBILDUNGSNACHWEIS: "Training Record (Transfer)",
      OTHER: "Other",
    },
    de: {
      TRAINING_CONTRACT: "Ausbildungsvertrag",
      TERMS_AND_CONDITIONS: "Allgemeine Geschäftsbedingungen",
      TRAINING_CERTIFICATE: "Ausbildungsnachweis",
      EXAM_APPLICATION: "Prüfungsantrag",
      DATA_PROTECTION: "Datenschutzerklärung",
      CONSENT_FORM: "Einverständniserklärung",
      COST_ESTIMATE: "Kostenvoranschlag",
      CERTIFICATE: "Bescheinigung",
      EXCUSE_LETTER: "Entschuldigungsschreiben",
      AUSBILDUNGSNACHWEIS: "Ausbildungsnachweis (Wechsel)",
      OTHER: "Sonstiges",
    },
  };

  return (
    labels[language]?.[type] ||
    labels["en"][type] ||
    type
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, l => l.toUpperCase())
  );
}

/**
 * Generate next version number for a template
 */
export async function generateNextVersion(
  templateName: string,
  currentVersion?: string
): Promise<string> {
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

/**
 * Generate sample data for template variables
 */
export function generateSampleDataForTemplate(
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
