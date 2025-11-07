import { Student, Branch } from "@prisma/client";
import { formatDate } from "./format-date.js";

/**
 * Document Variable Generators
 * Functions to generate template variables for different document types
 */

/**
 * Generate variables for DATENSCHUTZ document type
 * Note: This function assumes student.branch is validated and exists
 */
export function getDataProtectionVariables(
  student: Student & { branch: Branch },
  documentId: string
) {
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
 * Generate variables for EINVERSTAENDNISERKLAERUNG document type
 * Note: This function assumes student.branch is validated and exists
 */
export function getConsentDeclarationVariables(
  student: Student & { branch: Branch },
  documentId: string
) {
  const branch = student.branch;

  // Calculate if student is minor (under 18)
  const birthDate = new Date(student.birthday);
  const today = new Date();
  const age = today.getFullYear() - birthDate.getFullYear();
  const isMinor =
    age < 18 ||
    (age === 18 &&
      today < new Date(birthDate.getFullYear() + 18, birthDate.getMonth(), birthDate.getDate()));

  return {
    // Branch information
    branch: {
      city: branch.city || "",
      name: branch.name || "",
      email: branch.email || "",
      phone: branch.phone || "",
      address: branch.address || "",
      postcode: branch.postcode || "",
      owner_name: "Herr/Frau [Inhaber Name]", // Placeholder for now as requested
    },
    // Consent information - fixed values as requested
    consent: {
      newsletter: false,
      valid_until: "2026-04-30",
      medical_disclosure: true,
      special_agreements: "Keine besonderen Vereinbarungen.",
      medication_disclosure: true,
    },
    // Student information
    student: {
      city: student.city || "",
      email: student.email || "",
      phone: student.telephone || "",
      address: student.address || "",
      is_minor: isMinor,
      postcode: student.postcode || "",
      last_name: student.last_name || "",
      birth_date: formatDate(birthDate),
      first_name: student.first_name || "",
      birth_place: student.place_of_birth || "",
      guardian_name: isMinor ? "Erziehungsberechtigte(r)" : "", // Placeholder since guardian_name doesn't exist in schema
      has_second_guardian: false, // Set to false as requested
      second_guardian_name: "",
    },
    // Document information
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
    // Emergency contact - for minors only
    emergency: isMinor
      ? {
          contact_name: "Erziehungsberechtigte(r)", // Placeholder since guardian info not in schema
          relationship: "Erziehungsberechtigte(r)",
          contact_phone: student.telephone || "",
        }
      : {
          contact_name: "",
          relationship: "",
          contact_phone: "",
        },
  };
}
