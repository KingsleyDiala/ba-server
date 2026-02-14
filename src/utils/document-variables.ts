import { Student, Branch, PriceListEntryCategory, TrainingHoursType, Class } from "@prisma/client";
import { formatDate } from "./format-date.js";
import prisma from "../prismaClient.js";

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

  // Calculate if student is minor (under 18)
  const birthDate = new Date(student.birthday);
  const today = new Date();
  const age = calculateAge(birthDate, today);
  const isMinor = age < 18;

  // Calculate valid_until dynamically (1 year from generation)
  const validUntil = new Date();
  validUntil.setFullYear(validUntil.getFullYear() + 1);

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
      owner_name: branch.owner_name || branch.name || "",
      // Data protection contact - use owner as default if no specific DPO
      data_protection_officer: branch.owner_name || branch.name || "",
      privacy_email: branch.email || "",
    },
    // Student information with full details for the document
    student: {
      first_name: student.first_name || "",
      last_name: student.last_name || "",
      email: student.email || "",
      phone: student.telephone || "",
      address: student.address || "",
      city: student.city || "",
      postcode: student.postcode || "",
      birth_date: formatDate(birthDate),
      birth_place: student.place_of_birth || "",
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
      valid_until: formatDate(validUntil),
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

/**
 * Format price for display with thousands separator and 2 decimal places
 */
function formatPrice(amount: number): string {
  return amount.toLocaleString("de-DE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Interface for PriceListItem with relations
 */
interface PriceListItemWithRelations {
  id: string;
  description: string;
  main_class_price: number;
  class_id: string;
  entry_type: {
    id: string;
    name: string;
    category: PriceListEntryCategory;
  };
  tax_rate: {
    rate: number;
  };
  class: {
    name: string;
  };
}

/**
 * Interface for TrainingHours with relations
 */
interface TrainingHoursWithRelations {
  id: string;
  type: TrainingHoursType;
  mandatory_hours: number;
  product?: {
    id: string;
    name: string;
  } | null;
}

/**
 * Interface for cost estimate item
 */
interface CostEstimateItem {
  position: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: string;
  total: string;
  raw_total: number;
}

/**
 * Generate variables for KOSTENVORANSCHLAG (Cost Estimate) document type
 * This function fetches pricing data from PriceList and calculates totals
 */
export async function getKostenvoranschlagVariables(
  student: Student & { branch: Branch; classes?: Class[] },
  documentId: string,
  priceListId: string
): Promise<Record<string, any>> {
  const branch = student.branch;

  // Get the student's first class (or primary class)
  const studentClass = student.classes?.[0];
  if (!studentClass) {
    // Return empty structure with error message for missing class
    return getEmptyKostenvoranschlagVariables(student, branch, documentId, {
      error: "Student hat keine Führerscheinklasse zugewiesen",
    });
  }

  // Fetch price list with items for the student's class
  const priceList = await prisma.priceList.findUnique({
    where: {
      id: priceListId,
      deleted_at: null,
      archived_at: null,
    },
    include: {
      items: {
        where: {
          class_id: studentClass.id,
          deleted_at: null,
          archived_at: null,
          status: "ACTIVE",
        },
        include: {
          entry_type: true,
          tax_rate: true,
          class: true,
        },
      },
    },
  });

  if (!priceList) {
    return getEmptyKostenvoranschlagVariables(student, branch, documentId, {
      error: "Preisliste nicht gefunden oder nicht aktiv",
    });
  }

  if (priceList.items.length === 0) {
    return getEmptyKostenvoranschlagVariables(student, branch, documentId, {
      error: `Keine Preise für Klasse ${studentClass.name} in dieser Preisliste konfiguriert`,
    });
  }

  // Fetch training hours for the student's class
  const trainingHours = await prisma.trainingHours.findMany({
    where: {
      class_id: studentClass.id,
      deleted_at: null,
      archived_at: null,
    },
    include: {
      product: true,
    },
  });

  // Create training hours lookup map
  const trainingHoursMap = new Map<TrainingHoursType, TrainingHoursWithRelations>();
  trainingHours.forEach(th => {
    trainingHoursMap.set(th.type, th);
  });

  // Group price list items by category
  const itemsByCategory = new Map<PriceListEntryCategory, PriceListItemWithRelations[]>();
  priceList.items.forEach(item => {
    const category = item.entry_type.category;
    if (!itemsByCategory.has(category)) {
      itemsByCategory.set(category, []);
    }
    itemsByCategory.get(category)!.push(item as unknown as PriceListItemWithRelations);
  });

  // Build sections
  let positionCounter = 1;
  let _runningSubtotalNet = 0;
  let _runningVatAmount = 0;

  // 1. FEES (Grundgebühren)
  const fees: CostEstimateItem[] = [];
  const feeItems = itemsByCategory.get(PriceListEntryCategory.FEE) || [];
  feeItems.forEach(item => {
    const total = item.main_class_price;
    const taxRate = item.tax_rate.rate;
    const netAmount = total / (1 + taxRate / 100);
    const vatAmount = total - netAmount;

    fees.push({
      position: `${positionCounter}.${fees.length + 1}`,
      description: item.description,
      quantity: 1,
      unit: "Stück",
      unit_price: formatPrice(item.main_class_price),
      total: formatPrice(total),
      raw_total: total,
    });

    _runningSubtotalNet += netAmount;
    _runningVatAmount += vatAmount;
  });
  const feesSubtotal = fees.reduce((sum, f) => sum + f.raw_total, 0);
  if (fees.length > 0) {
    positionCounter++;
  }

  // 2. THEORY (Theoretische Ausbildung)
  const theory: CostEstimateItem[] = [];
  const theoryItems = itemsByCategory.get(PriceListEntryCategory.THEORY) || [];
  const theoryHours = trainingHoursMap.get(TrainingHoursType.THEORY);
  const totalTheoryHours = theoryHours?.mandatory_hours || 0;

  theoryItems.forEach(item => {
    const hours = totalTheoryHours;
    const total = item.main_class_price * hours;
    const taxRate = item.tax_rate.rate;
    const netAmount = total / (1 + taxRate / 100);
    const vatAmount = total - netAmount;

    theory.push({
      position: `${positionCounter}.${theory.length + 1}`,
      description: item.description,
      quantity: hours,
      unit: hours > 1 ? "Doppelstunden" : "Doppelstunde",
      unit_price: formatPrice(item.main_class_price),
      total: formatPrice(total),
      raw_total: total,
    });

    _runningSubtotalNet += netAmount;
    _runningVatAmount += vatAmount;
  });
  const theorySubtotal = theory.reduce((sum, t) => sum + t.raw_total, 0);
  if (theory.length > 0) {
    positionCounter++;
  }

  // 3. PRACTICE (Praktische Ausbildung)
  const practice: CostEstimateItem[] = [];
  const practiceItems = itemsByCategory.get(PriceListEntryCategory.PRACTICE) || [];
  const practicalHours = trainingHoursMap.get(TrainingHoursType.PRACTICAL);
  const estimatedPracticalHours = practicalHours?.mandatory_hours || 5; // Default estimate (minimum)

  practiceItems.forEach(item => {
    const hours = estimatedPracticalHours;
    const total = item.main_class_price * hours;
    const taxRate = item.tax_rate.rate;
    const netAmount = total / (1 + taxRate / 100);
    const vatAmount = total - netAmount;

    practice.push({
      position: `${positionCounter}.${practice.length + 1}`,
      description: item.description,
      quantity: hours,
      unit: hours > 1 ? "Fahrstunden à 45 Min." : "Fahrstunde à 45 Min.",
      unit_price: formatPrice(item.main_class_price),
      total: formatPrice(total),
      raw_total: total,
    });

    _runningSubtotalNet += netAmount;
    _runningVatAmount += vatAmount;
  });
  const practiceSubtotal = practice.reduce((sum, p) => sum + p.raw_total, 0);
  if (practice.length > 0) {
    positionCounter++;
  }

  // 4. SPECIAL_TRIP (Sonderfahrten)
  const specialTrips: CostEstimateItem[] = [];
  const specialTripItems = itemsByCategory.get(PriceListEntryCategory.SPECIAL_TRIP) || [];

  // Map training hour types to their hours
  const specialHoursMap = new Map<string, number>([
    ["autobahn", trainingHoursMap.get(TrainingHoursType.SPECIAL_HIGHWAY)?.mandatory_hours || 4],
    ["überland", trainingHoursMap.get(TrainingHoursType.SPECIAL_RURAL)?.mandatory_hours || 5],
    ["nacht", trainingHoursMap.get(TrainingHoursType.SPECIAL_NIGHT)?.mandatory_hours || 3],
  ]);

  specialTripItems.forEach(item => {
    // Try to determine hours from item name
    const itemNameLower = item.description.toLowerCase();
    let hours = 1;
    if (itemNameLower.includes("autobahn")) {
      hours = specialHoursMap.get("autobahn") || 4;
    } else if (itemNameLower.includes("überland") || itemNameLower.includes("ueberland")) {
      hours = specialHoursMap.get("überland") || 5;
    } else if (itemNameLower.includes("nacht")) {
      hours = specialHoursMap.get("nacht") || 3;
    }

    const total = item.main_class_price * hours;
    const taxRate = item.tax_rate.rate;
    const netAmount = total / (1 + taxRate / 100);
    const vatAmount = total - netAmount;

    specialTrips.push({
      position: `${positionCounter}.${specialTrips.length + 1}`,
      description: item.description,
      quantity: hours,
      unit: hours > 1 ? "Fahrstunden" : "Fahrstunde",
      unit_price: formatPrice(item.main_class_price),
      total: formatPrice(total),
      raw_total: total,
    });

    _runningSubtotalNet += netAmount;
    _runningVatAmount += vatAmount;
  });
  const specialTripsSubtotal = specialTrips.reduce((sum, s) => sum + s.raw_total, 0);
  if (specialTrips.length > 0) {
    positionCounter++;
  }

  // 5. EXAM (Prüfungen)
  const exams: CostEstimateItem[] = [];
  const examItems = itemsByCategory.get(PriceListEntryCategory.EXAM) || [];

  examItems.forEach(item => {
    const total = item.main_class_price;
    const taxRate = item.tax_rate.rate;
    const netAmount = total / (1 + taxRate / 100);
    const vatAmount = total - netAmount;

    exams.push({
      position: `${positionCounter}.${exams.length + 1}`,
      description: item.description,
      quantity: 1,
      unit: "Stück",
      unit_price: formatPrice(item.main_class_price),
      total: formatPrice(total),
      raw_total: total,
    });

    _runningSubtotalNet += netAmount;
    _runningVatAmount += vatAmount;
  });
  const examsSubtotal = exams.reduce((sum, e) => sum + e.raw_total, 0);

  // 6. MATERIAL (Lehrmaterial)
  const materials: CostEstimateItem[] = [];
  const materialItems = itemsByCategory.get(PriceListEntryCategory.MATERIAL) || [];

  materialItems.forEach(item => {
    const total = item.main_class_price;
    const taxRate = item.tax_rate.rate;
    const netAmount = total / (1 + taxRate / 100);
    const vatAmount = total - netAmount;

    materials.push({
      position: `${positionCounter}.${materials.length + 1}`,
      description: item.description,
      quantity: 1,
      unit: "Stück",
      unit_price: formatPrice(item.main_class_price),
      total: formatPrice(total),
      raw_total: total,
    });

    _runningSubtotalNet += netAmount;
    _runningVatAmount += vatAmount;
  });
  const materialsSubtotal = materials.reduce((sum, m) => sum + m.raw_total, 0);

  // Calculate totals
  const totalGross =
    feesSubtotal +
    theorySubtotal +
    practiceSubtotal +
    specialTripsSubtotal +
    examsSubtotal +
    materialsSubtotal;

  // Use average tax rate (typically 19% in Germany for driving school services)
  const averageTaxRate = 19;
  const subtotalNet = totalGross / (1 + averageTaxRate / 100);
  const vatAmount = totalGross - subtotalNet;

  return {
    // Branch information
    branch: {
      name: branch.name || "",
      address: branch.address || "",
      city: branch.city || "",
      postcode: branch.postcode || "",
      phone: branch.phone || "",
      email: branch.email || "",
      owner_name: branch.owner_name || branch.name || "",
    },
    // Student information
    student: {
      first_name: student.first_name || "",
      last_name: student.last_name || "",
      address: student.address || "",
      city: student.city || "",
      postcode: student.postcode || "",
      phone: student.telephone || "",
      email: student.email || "",
      license_class: studentClass.name,
    },
    // Document information
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
    // Price list information
    priceList: {
      name: priceList.name,
    },
    // Sections with items
    fees: {
      items: fees,
      subtotal: formatPrice(feesSubtotal),
      has_items: fees.length > 0,
    },
    theory: {
      items: theory,
      subtotal: formatPrice(theorySubtotal),
      total_hours: totalTheoryHours,
      has_items: theory.length > 0,
    },
    practice: {
      items: practice,
      subtotal: formatPrice(practiceSubtotal),
      estimated_hours: estimatedPracticalHours,
      has_items: practice.length > 0,
      is_estimate: true,
    },
    specialTrips: {
      items: specialTrips,
      subtotal: formatPrice(specialTripsSubtotal),
      has_items: specialTrips.length > 0,
    },
    exams: {
      items: exams,
      subtotal: formatPrice(examsSubtotal),
      has_items: exams.length > 0,
    },
    materials: {
      items: materials,
      subtotal: formatPrice(materialsSubtotal),
      has_items: materials.length > 0,
    },
    // Totals
    totals: {
      subtotal_net: formatPrice(subtotalNet),
      vat_rate: averageTaxRate,
      vat_amount: formatPrice(vatAmount),
      total_gross: formatPrice(totalGross),
      raw_total_gross: totalGross,
    },
    // Metadata for template conditionals
    has_any_items:
      fees.length > 0 ||
      theory.length > 0 ||
      practice.length > 0 ||
      specialTrips.length > 0 ||
      exams.length > 0 ||
      materials.length > 0,
    error: null,
  };
}

/**
 * Generate empty variables structure for Kostenvoranschlag when data is missing
 */
function getEmptyKostenvoranschlagVariables(
  student: Student,
  branch: Branch,
  documentId: string,
  options: { error?: string } = {}
): Record<string, any> {
  return {
    branch: {
      name: branch.name || "",
      address: branch.address || "",
      city: branch.city || "",
      postcode: branch.postcode || "",
      phone: branch.phone || "",
      email: branch.email || "",
      owner_name: branch.owner_name || branch.name || "",
    },
    student: {
      first_name: student.first_name || "",
      last_name: student.last_name || "",
      address: student.address || "",
      city: student.city || "",
      postcode: student.postcode || "",
      phone: student.telephone || "",
      email: student.email || "",
      license_class: "---",
    },
    document: {
      id: documentId,
      generated_date: formatDate(new Date()),
    },
    priceList: {
      name: "---",
    },
    fees: { items: [], subtotal: "0,00", has_items: false },
    theory: { items: [], subtotal: "0,00", total_hours: 0, has_items: false },
    practice: {
      items: [],
      subtotal: "0,00",
      estimated_hours: 0,
      has_items: false,
      is_estimate: true,
    },
    specialTrips: { items: [], subtotal: "0,00", has_items: false },
    exams: { items: [], subtotal: "0,00", has_items: false },
    materials: { items: [], subtotal: "0,00", has_items: false },
    totals: {
      subtotal_net: "0,00",
      vat_rate: 19,
      vat_amount: "0,00",
      total_gross: "0,00",
      raw_total_gross: 0,
    },
    has_any_items: false,
    error: options.error || null,
  };
}
