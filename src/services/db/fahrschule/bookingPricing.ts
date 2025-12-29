/**
 * Booking Pricing Service
 * Calculates lesson prices for students based on their price list
 */

import prisma from "../../../prismaClient.js";
import { Prisma, PriceListEntryCategory } from "@prisma/client";
import { NotFoundError, BadRequestError } from "@/middleware/appError.js";
import { createServiceMessages } from "@/utils/service-translation-helper.js";
import { canStudentBookAppointments } from "@/services/document-service.js";
import { translateDocumentTypes } from "@/utils/document-validation-helper.js";

// Categories that are valid for booking lessons (excludes FEE, MISSING, MATERIAL, OTHER)
const BOOKABLE_CATEGORIES: PriceListEntryCategory[] = [
  PriceListEntryCategory.PRACTICE,
  PriceListEntryCategory.SPECIAL_TRIP,
  PriceListEntryCategory.THEORY,
  PriceListEntryCategory.EXAM,
];

export interface CalculatePriceParams {
  student_id: string;
  product_id?: string; // Direct lookup by entry type ID (preferred)
  lesson_type?: string; // DEPRECATED: Fallback string matching (e.g., "NORMAL", "HIGHWAY")
  duration_minutes: number;
  class_id?: string; // Optional - if not provided, uses student's first class
  language?: string;
}

export interface PriceBreakdown {
  unit_price: number; // Price per training unit (45 mins)
  total_price: number; // Total calculated price
  duration_minutes: number;
  training_units: number; // How many 45-min units this represents
  mins_per_unit: number; // Minutes per training unit (usually 45)
  lesson_type: {
    id: string;
    name: string;
    category: string;
  };
  class: {
    id: string;
    name: string;
  };
  price_list: {
    id: string;
    name: string;
  };
  tax_rate?: {
    rate: number;
    description: string;
  };
  // Cancellation policy info
  cancellation_policy?: {
    free_cancellation_hours: number;
    late_cancellation_fee_percentage: number;
  };
}

export interface StudentBookingInfo {
  student_id: string;
  student_name: string;
  booking_restricted: boolean;
  restriction_reason?: string | null;
  available_classes: Array<{
    id: string;
    name: string;
  }>;
  price_list?: {
    id: string;
    name: string;
  } | null;
  // Document eligibility for booking
  documents_signed: boolean;
  missing_documents?: string[];
  missing_documents_message?: string;
  // Combined eligibility check
  can_book: boolean;
  cannot_book_reason?: string;
}

/**
 * Get student booking info including restrictions, available classes, and document eligibility
 */
export async function getStudentBookingInfo(
  studentId: string,
  language = "de"
): Promise<StudentBookingInfo> {
  const messages = createServiceMessages(language);

  const student = await prisma.student.findUnique({
    where: { id: studentId, deleted_at: null },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      booking_restricted: true,
      restriction_reason: true,
      price_list_id: true,
      price_list: {
        select: {
          id: true,
          name: true,
        },
      },
      classes: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(messages.validation.notFound("Student"));
  }

  // Check document eligibility
  const { canBook: documentsSigned, missingDocuments } =
    await canStudentBookAppointments(studentId);

  // Translate missing document types for user-friendly display
  const translatedMissingDocs =
    missingDocuments.length > 0 ? translateDocumentTypes(missingDocuments, messages) : undefined;

  // Determine overall booking eligibility
  let canBook = true;
  let cannotBookReason: string | undefined;

  if (student.booking_restricted) {
    canBook = false;
    cannotBookReason = student.restriction_reason || messages.custom("student.booking_restricted");
  } else if (!documentsSigned) {
    canBook = false;
    cannotBookReason = messages.custom("appointment.student_documents_must_be_signed", {
      documentTypes: translatedMissingDocs || "",
    });
  } else if (student.classes.length === 0) {
    canBook = false;
    cannotBookReason =
      language === "de" ? "Keine Führerscheinklasse zugewiesen" : "No license class assigned";
  }

  return {
    student_id: student.id,
    student_name: `${student.first_name} ${student.last_name}`,
    booking_restricted: student.booking_restricted,
    restriction_reason: student.restriction_reason,
    available_classes: student.classes,
    price_list: student.price_list,
    // Document eligibility
    documents_signed: documentsSigned,
    missing_documents:
      missingDocuments.length > 0 ? missingDocuments.map(d => d.document_type) : undefined,
    missing_documents_message: translatedMissingDocs,
    // Combined eligibility
    can_book: canBook,
    cannot_book_reason: cannotBookReason,
  };
}

/**
 * Calculate the price for a lesson based on student's price list
 * Supports two lookup methods:
 * 1. product_id (preferred): Direct lookup by entry type ID
 * 2. lesson_type (deprecated): String-based matching with fallback strategies
 */
export async function calculateBookingPrice(params: CalculatePriceParams): Promise<PriceBreakdown> {
  const { student_id, product_id, lesson_type, duration_minutes, language = "de" } = params;
  const messages = createServiceMessages(language);

  // Validate that at least one lookup method is provided
  if (!product_id && !lesson_type) {
    throw new BadRequestError(
      language === "de"
        ? "Entweder product_id oder lesson_type muss angegeben werden"
        : "Either product_id or lesson_type must be provided"
    );
  }

  // Get student with price list and classes
  const student = await prisma.student.findUnique({
    where: { id: student_id, deleted_at: null },
    include: {
      price_list: {
        include: {
          items: {
            where: { deleted_at: null },
            include: {
              entry_type: true,
              class: true,
              tax_rate: true,
            },
          },
        },
      },
      classes: {
        select: { id: true, name: true },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(messages.validation.notFound("Student"));
  }

  if (!student.price_list) {
    throw new BadRequestError(
      language === "de"
        ? "Diesem Schüler ist keine Preisliste zugeordnet"
        : "No price list assigned to this student"
    );
  }

  if (student.classes.length === 0) {
    throw new BadRequestError(
      language === "de"
        ? "Diesem Schüler sind keine Klassen zugeordnet"
        : "No classes assigned to this student"
    );
  }

  // Determine which class to use
  const classId = params.class_id || student.classes[0].id;
  const selectedClass = student.classes.find(c => c.id === classId);

  if (!selectedClass) {
    throw new BadRequestError(
      language === "de"
        ? "Die angegebene Klasse ist diesem Schüler nicht zugeordnet"
        : "The specified class is not assigned to this student"
    );
  }

  // Filter items for this class
  const classItems = student.price_list.items.filter(
    item => item.class_id === classId && item.entry_type
  );

  let priceListItem;

  // PRIMARY METHOD: Direct lookup by product_id (preferred)
  if (product_id) {
    priceListItem = classItems.find(item => item.entry_type_id === product_id);

    if (!priceListItem) {
      throw new NotFoundError(
        language === "de"
          ? `Kein Preis für Produkt-ID "${product_id}" in der Preisliste für Klasse ${selectedClass.name} gefunden.`
          : `No price found for product ID "${product_id}" in price list for class ${selectedClass.name}.`
      );
    }
  }
  // FALLBACK METHOD: String-based matching (deprecated)
  else if (lesson_type) {
    // Log deprecation warning
    console.warn(
      `[DEPRECATED] calculateBookingPrice called with lesson_type="${lesson_type}". ` +
        `Please use product_id for reliable price lookup.`
    );

    // Mapping of lesson types to possible entry type names and categories
    const lessonTypeMapping: Record<string, { names: string[]; category: string }> = {
      NORMAL: {
        names: ["Normale Fahrstunde", "Fahrstunde", "Normal", "Übungsfahrt"],
        category: "PRACTICE",
      },
      HIGHWAY: { names: ["Autobahn", "Autobahnfahrt", "Highway"], category: "SPECIAL_TRIP" },
      OVERLAND: {
        names: ["Überland", "Überlandfahrt", "Überland Fahrt", "Overland"],
        category: "SPECIAL_TRIP",
      },
      NIGHT: {
        names: ["Nachtfahrt", "Dämmerung/Dunkelheit", "Night", "Beleuchtungsfahrt"],
        category: "SPECIAL_TRIP",
      },
      SPECIAL: { names: ["Sonderfahrt", "Spezialfahrt", "Special"], category: "SPECIAL_TRIP" },
      EXAM: {
        names: ["Prüfungsvorbereitung", "Prüfung", "Exam", "Prüfungsfahrt"],
        category: "PRACTICE",
      },
      THEORY: { names: ["Theorie", "Theorieunterricht", "Theory"], category: "THEORY" },
      SIMULATOR: { names: ["Simulator", "Simulatorfahrt"], category: "PRACTICE" },
    };

    const mapping = lessonTypeMapping[lesson_type];
    const possibleNames = mapping?.names || [lesson_type];
    const fallbackCategory = mapping?.category || "PRACTICE";

    // Strategy 1: Exact name match (case-insensitive)
    priceListItem = classItems.find(item =>
      possibleNames.some(name => item.entry_type.name.toLowerCase() === name.toLowerCase())
    );

    // Strategy 2: Partial name match (contains)
    if (!priceListItem) {
      priceListItem = classItems.find(item =>
        possibleNames.some(name => item.entry_type.name.toLowerCase().includes(name.toLowerCase()))
      );
    }

    // Strategy 3: Category fallback - find any item in the same category
    if (!priceListItem) {
      priceListItem = classItems.find(item => item.entry_type.category === fallbackCategory);
    }

    // Strategy 4: For SPECIAL types, try finding any SPECIAL_TRIP category item
    if (!priceListItem && ["HIGHWAY", "OVERLAND", "NIGHT", "SPECIAL"].includes(lesson_type)) {
      priceListItem = classItems.find(item => item.entry_type.category === "SPECIAL_TRIP");
    }

    // Strategy 5: Last resort - find any PRACTICE item for driving lessons
    if (!priceListItem && lesson_type !== "THEORY") {
      priceListItem = classItems.find(item => item.entry_type.category === "PRACTICE");
    }

    if (!priceListItem) {
      throw new NotFoundError(
        language === "de"
          ? `Kein Preis für "${lesson_type}" in der Preisliste für Klasse ${selectedClass.name} gefunden. Bitte überprüfen Sie, ob ein Eintrag für diese Fahrstundenart in der Preisliste vorhanden ist.`
          : `No price found for "${lesson_type}" in price list for class ${selectedClass.name}. Please ensure an entry for this lesson type exists in the price list.`
      );
    }
  }

  // Get training hours configuration for this class and entry type
  const trainingHours = await prisma.trainingHours.findFirst({
    where: {
      class_id: classId,
      product_id: priceListItem.entry_type_id,
      deleted_at: null,
    },
  });

  // Default to 45 minutes per unit if not configured
  const minsPerUnit = trainingHours?.mins_per_hour || 45;

  // Calculate training units and total price
  const trainingUnits = duration_minutes / minsPerUnit;
  const unitPrice = priceListItem.main_class_price || 0;
  const totalPrice = new Prisma.Decimal(unitPrice).mul(trainingUnits).toNumber();

  return {
    unit_price: unitPrice,
    total_price: totalPrice,
    duration_minutes,
    training_units: trainingUnits,
    mins_per_unit: minsPerUnit,
    lesson_type: {
      id: priceListItem.entry_type.id,
      name: priceListItem.entry_type.name,
      category: priceListItem.entry_type.category,
    },
    class: {
      id: selectedClass.id,
      name: selectedClass.name,
    },
    price_list: {
      id: student.price_list.id,
      name: student.price_list.name,
    },
    tax_rate: priceListItem.tax_rate
      ? {
          rate: priceListItem.tax_rate.rate,
          description: priceListItem.tax_rate.description,
        }
      : undefined,
    // Standard cancellation policy - could be made configurable per instructor
    cancellation_policy: {
      free_cancellation_hours: 24,
      late_cancellation_fee_percentage: 50,
    },
  };
}

/**
 * Get available lesson types for a student based on their price list and class
 */
export async function getAvailableLessonTypes(
  studentId: string,
  classId?: string,
  language = "de"
) {
  const messages = createServiceMessages(language);

  const student = await prisma.student.findUnique({
    where: { id: studentId, deleted_at: null },
    include: {
      price_list: {
        include: {
          items: {
            where: {
              deleted_at: null,
              status: "ACTIVE",
            },
            include: {
              entry_type: true,
              class: true,
            },
          },
        },
      },
      classes: {
        select: { id: true, name: true },
      },
    },
  });

  if (!student) {
    throw new NotFoundError(messages.validation.notFound("Student"));
  }

  if (!student.price_list) {
    return [];
  }

  // Determine which class to filter by
  const targetClassId = classId || student.classes[0]?.id;

  if (!targetClassId) {
    return [];
  }

  // Get unique lesson types for this class from the price list
  // Filter to only include bookable categories (excludes FEE, MISSING, MATERIAL, OTHER)
  const lessonTypes = student.price_list.items
    .filter(
      item =>
        item.class_id === targetClassId &&
        item.entry_type &&
        BOOKABLE_CATEGORIES.includes(item.entry_type.category as PriceListEntryCategory)
    )
    .map(item => {
      // Return localized name based on language (fallback to German name)
      const localizedName =
        language === "en" && item.entry_type.name_en
          ? item.entry_type.name_en
          : item.entry_type.name;

      return {
        id: item.entry_type.id,
        name: localizedName,
        name_de: item.entry_type.name, // Always include German name for reference
        name_en: item.entry_type.name_en, // Always include English name if available
        category: item.entry_type.category,
        price_per_unit: item.main_class_price || 0,
      };
    });

  // Remove duplicates
  const uniqueTypes = lessonTypes.filter(
    (type, index, self) => index === self.findIndex(t => t.id === type.id)
  );

  return uniqueTypes;
}
