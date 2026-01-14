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
  const age = calculateAge(birthDate, today);
  const isMinor = age < 18;

  // Calculate valid_until dynamically (1 year from generation)
  const validUntil = new Date();
  validUntil.setFullYear(validUntil.getFullYear() + 1);

  return {
    // Branch information
    branch: {
      city: branch.city || "",
      name: branch.name || "",
      email: branch.email || "",
      phone: branch.phone || "",
      address: branch.address || "",
      postcode: branch.postcode || "",
      owner_name: branch.owner_name || branch.name || "", // Use branch owner_name, fallback to branch name
    },
    // Consent information - dynamic values
    consent: {
      newsletter: false,
      valid_until: formatDate(validUntil), // Dynamic: 1 year from generation
      medical_disclosure: true,
      special_agreements: "Keine besonderen Vereinbarungen.",
      medication_disclosure: true,
    },
    // Student information with real guardian data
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
      // Real guardian data from database
      guardian_name: student.guardian_name || "",
      guardian_phone: student.guardian_phone || "",
      guardian_email: student.guardian_email || "",
      guardian_relationship: student.guardian_relationship || "",
      has_second_guardian: !!student.second_guardian_name,
      second_guardian_name: student.second_guardian_name || "",
      second_guardian_phone: student.second_guardian_phone || "",
      second_guardian_relationship: student.second_guardian_relationship || "",
    },
    // Document information
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
    // Emergency contact - use guardian data for minors, otherwise empty
    emergency: {
      contact_name: student.guardian_name || "",
      relationship: student.guardian_relationship || "",
      contact_phone: student.guardian_phone || student.telephone || "",
    },
  };
}
