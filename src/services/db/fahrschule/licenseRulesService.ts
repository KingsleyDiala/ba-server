/**
 * License Rules Service
 *
 * Admin service for managing license prerequisites and credit rules.
 * These are the rules that govern license requirements and training hour reductions.
 */

import prisma from "@/prismaClient.js";
import type { CreditRuleType, TrainingHoursType, Prisma } from "@prisma/client";

// ============================================================================
// License Prerequisites
// ============================================================================

/**
 * Get all active license prerequisites
 */
export async function getLicensePrerequisites() {
  return prisma.licensePrerequisite.findMany({
    where: {
      is_active: true,
      deleted_at: null,
    },
    include: {
      target_class: true,
      required_class: true,
    },
    orderBy: [{ target_class_id: "asc" }, { required_class_id: "asc" }],
  });
}

/**
 * Get a single license prerequisite by ID
 */
export async function getLicensePrerequisiteById(id: string) {
  return prisma.licensePrerequisite.findFirst({
    where: {
      id,
      is_active: true,
      deleted_at: null,
    },
    include: {
      target_class: true,
      required_class: true,
    },
  });
}

/**
 * Get prerequisites for a specific class
 */
export async function getPrerequisitesForClass(classId: string) {
  return prisma.licensePrerequisite.findMany({
    where: {
      target_class_id: classId,
      is_active: true,
      deleted_at: null,
    },
    include: {
      required_class: true,
    },
  });
}

interface CreatePrerequisiteData {
  target_class_id: string;
  required_class_id?: string | null;
  min_age: number;
  exam_min_age: number;
  min_months_held?: number | null;
  allows_bf17?: boolean;
  notes?: string | null;
}

/**
 * Create a new license prerequisite
 */
export async function createLicensePrerequisite(data: CreatePrerequisiteData) {
  // Check if prerequisite already exists (including soft-deleted)
  const existing = await prisma.licensePrerequisite.findFirst({
    where: {
      target_class_id: data.target_class_id,
      required_class_id: data.required_class_id ?? null,
    },
  });

  if (existing) {
    // If the existing record is soft-deleted, restore and update it
    if (existing.deleted_at !== null) {
      return prisma.licensePrerequisite.update({
        where: { id: existing.id },
        data: {
          min_age: data.min_age,
          exam_min_age: data.exam_min_age,
          min_months_held: data.min_months_held,
          allows_bf17: data.allows_bf17 ?? false,
          notes: data.notes,
          is_active: true,
          deleted_at: null,
        },
        include: {
          target_class: true,
          required_class: true,
        },
      });
    }
    // Active record exists - throw duplicate error
    throw new Error(`Prerequisite already exists for this class combination`);
  }

  return prisma.licensePrerequisite.create({
    data: {
      target_class_id: data.target_class_id,
      required_class_id: data.required_class_id,
      min_age: data.min_age,
      exam_min_age: data.exam_min_age,
      min_months_held: data.min_months_held,
      allows_bf17: data.allows_bf17 ?? false,
      notes: data.notes,
    },
    include: {
      target_class: true,
      required_class: true,
    },
  });
}

interface UpdatePrerequisiteData {
  min_age?: number;
  exam_min_age?: number;
  min_months_held?: number | null;
  allows_bf17?: boolean;
  notes?: string | null;
  is_active?: boolean;
}

/**
 * Update a license prerequisite
 */
export async function updateLicensePrerequisite(id: string, data: UpdatePrerequisiteData) {
  const existing = await prisma.licensePrerequisite.findFirst({
    where: {
      id,
      deleted_at: null,
    },
  });

  if (!existing) {
    throw new Error("Prerequisite not found");
  }

  return prisma.licensePrerequisite.update({
    where: { id },
    data: {
      min_age: data.min_age,
      exam_min_age: data.exam_min_age,
      min_months_held: data.min_months_held,
      allows_bf17: data.allows_bf17,
      notes: data.notes,
      is_active: data.is_active,
    },
    include: {
      target_class: true,
      required_class: true,
    },
  });
}

/**
 * Soft delete a license prerequisite
 */
export async function deleteLicensePrerequisite(id: string) {
  const existing = await prisma.licensePrerequisite.findFirst({
    where: {
      id,
      deleted_at: null,
    },
  });

  if (!existing) {
    throw new Error("Prerequisite not found");
  }

  return prisma.licensePrerequisite.update({
    where: { id },
    data: {
      deleted_at: new Date(),
      is_active: false,
    },
  });
}

// ============================================================================
// License Credit Rules
// ============================================================================

/**
 * Get all active license credit rules
 */
export async function getLicenseCreditRules() {
  return prisma.licenseCreditRule.findMany({
    where: {
      deleted_at: null,
    },
    include: {
      source_class: true,
      target_class: true,
    },
    orderBy: [{ source_class_id: "asc" }, { target_class_id: "asc" }],
  });
}

/**
 * Get a single credit rule by ID
 */
export async function getLicenseCreditRuleById(id: string) {
  return prisma.licenseCreditRule.findFirst({
    where: {
      id,
      deleted_at: null,
    },
    include: {
      source_class: true,
      target_class: true,
    },
  });
}

/**
 * Get credit rules for a specific class transition
 */
export async function getCreditRulesForTransition(sourceClassId: string, targetClassId: string) {
  return prisma.licenseCreditRule.findMany({
    where: {
      source_class_id: sourceClassId,
      target_class_id: targetClassId,
      is_active: true,
      deleted_at: null,
    },
  });
}

interface CreateCreditRuleData {
  source_class_id: string;
  target_class_id: string;
  training_type: TrainingHoursType;
  credit_type: CreditRuleType;
  credit_value: number;
  min_months_held?: number | null;
  description?: string | null;
}

/**
 * Create a new license credit rule
 */
export async function createLicenseCreditRule(data: CreateCreditRuleData) {
  // Check if rule already exists for this combination (including soft-deleted)
  const existing = await prisma.licenseCreditRule.findFirst({
    where: {
      source_class_id: data.source_class_id,
      target_class_id: data.target_class_id,
      training_type: data.training_type,
    },
  });

  if (existing) {
    // If the existing record is soft-deleted, restore and update it
    if (existing.deleted_at !== null) {
      return prisma.licenseCreditRule.update({
        where: { id: existing.id },
        data: {
          credit_type: data.credit_type,
          credit_value: data.credit_value,
          min_months_held: data.min_months_held,
          description: data.description,
          is_active: true,
          deleted_at: null,
        },
        include: {
          source_class: true,
          target_class: true,
        },
      });
    }
    // Active record exists - throw duplicate error
    throw new Error(`Credit rule already exists for this class/training type combination`);
  }

  return prisma.licenseCreditRule.create({
    data: {
      source_class_id: data.source_class_id,
      target_class_id: data.target_class_id,
      training_type: data.training_type,
      credit_type: data.credit_type,
      credit_value: data.credit_value,
      min_months_held: data.min_months_held,
      description: data.description,
    },
    include: {
      source_class: true,
      target_class: true,
    },
  });
}

interface UpdateCreditRuleData {
  credit_type?: CreditRuleType;
  credit_value?: number;
  min_months_held?: number | null;
  description?: string | null;
  is_active?: boolean;
}

/**
 * Update a license credit rule
 */
export async function updateLicenseCreditRule(id: string, data: UpdateCreditRuleData) {
  const existing = await prisma.licenseCreditRule.findFirst({
    where: {
      id,
      deleted_at: null,
    },
  });

  if (!existing) {
    throw new Error("Credit rule not found");
  }

  const updateData: Prisma.LicenseCreditRuleUpdateInput = {};

  if (data.credit_type !== undefined) {
    updateData.credit_type = data.credit_type;
  }
  if (data.credit_value !== undefined) {
    updateData.credit_value = data.credit_value;
  }
  if (data.min_months_held !== undefined) {
    updateData.min_months_held = data.min_months_held;
  }
  if (data.description !== undefined) {
    updateData.description = data.description;
  }
  if (data.is_active !== undefined) {
    updateData.is_active = data.is_active;
  }

  return prisma.licenseCreditRule.update({
    where: { id },
    data: updateData,
    include: {
      source_class: true,
      target_class: true,
    },
  });
}

/**
 * Soft delete a license credit rule
 */
export async function deleteLicenseCreditRule(id: string) {
  const existing = await prisma.licenseCreditRule.findFirst({
    where: {
      id,
      deleted_at: null,
    },
  });

  if (!existing) {
    throw new Error("Credit rule not found");
  }

  return prisma.licenseCreditRule.update({
    where: { id },
    data: {
      deleted_at: new Date(),
      is_active: false,
    },
  });
}

// ============================================================================
// Bulk Operations
// ============================================================================

/**
 * Import default German driving license rules
 * This includes standard prerequisites and credit rules per FeV regulations
 */
export async function importDefaultGermanRules() {
  // Get all classes to map names to IDs
  const classes = await prisma.class.findMany({
    where: { deleted_at: null },
  });

  const classMap = new Map(classes.map(c => [c.name, c.id]));

  const results = {
    prerequisitesCreated: 0,
    creditRulesCreated: 0,
    errors: [] as string[],
  };

  // Define standard German prerequisites per FeV
  const prerequisites: Array<{
    targetClass: string;
    requiredClass: string | null;
    minAge: number;
    examMinAge: number;
    holdingMonths?: number;
    allowsBf17?: boolean;
  }> = [
    // Class B - Can start at 17 (BF17)
    { targetClass: "B", requiredClass: null, minAge: 16, examMinAge: 17, allowsBf17: true },
    // Class BE - Requires B
    { targetClass: "BE", requiredClass: "B", minAge: 18, examMinAge: 18 },
    // A1 - Motorcycles up to 125cc
    { targetClass: "A1", requiredClass: null, minAge: 15, examMinAge: 16 },
    // A2 - Motorcycles up to 35kW, or upgrade from A1 after 2 years
    { targetClass: "A2", requiredClass: "A1", minAge: 18, examMinAge: 18, holdingMonths: 24 },
    { targetClass: "A2", requiredClass: null, minAge: 18, examMinAge: 18 },
    // A - All motorcycles, or upgrade from A2 after 2 years
    { targetClass: "A", requiredClass: "A2", minAge: 20, examMinAge: 20, holdingMonths: 24 },
    { targetClass: "A", requiredClass: null, minAge: 24, examMinAge: 24 },
    // Class C - Trucks, requires B
    { targetClass: "C", requiredClass: "B", minAge: 18, examMinAge: 21 },
    // Class CE - Truck with trailer
    { targetClass: "CE", requiredClass: "C", minAge: 21, examMinAge: 21 },
    // Class D - Buses, requires B
    { targetClass: "D", requiredClass: "B", minAge: 21, examMinAge: 24 },
    // Class D1 - Small buses
    { targetClass: "D1", requiredClass: "B", minAge: 18, examMinAge: 21 },
  ];

  for (const prereq of prerequisites) {
    const targetClassId = classMap.get(prereq.targetClass);
    if (!targetClassId) {
      results.errors.push(`Target class not found: ${prereq.targetClass}`);
      continue;
    }

    let requiredClassId: string | undefined;
    if (prereq.requiredClass) {
      requiredClassId = classMap.get(prereq.requiredClass);
      if (!requiredClassId) {
        results.errors.push(`Required class not found: ${prereq.requiredClass}`);
        continue;
      }
    }

    try {
      await createLicensePrerequisite({
        target_class_id: targetClassId,
        required_class_id: requiredClassId,
        min_age: prereq.minAge,
        exam_min_age: prereq.examMinAge,
        min_months_held: prereq.holdingMonths,
        allows_bf17: prereq.allowsBf17,
      });
      results.prerequisitesCreated++;
    } catch {
      // Already exists, skip
    }
  }

  // Define standard German credit rules
  const creditRules: Array<{
    sourceClass: string;
    targetClass: string;
    trainingType: TrainingHoursType;
    creditType: CreditRuleType;
    creditValue: number;
  }> = [
    // A1 → A2: Reduced practical training (only practical test, no mandatory lessons)
    {
      sourceClass: "A1",
      targetClass: "A2",
      trainingType: "PRACTICAL",
      creditType: "WAIVE",
      creditValue: 0,
    },
    // A2 → A: Same reduction
    {
      sourceClass: "A2",
      targetClass: "A",
      trainingType: "PRACTICAL",
      creditType: "WAIVE",
      creditValue: 0,
    },
    // B → C: Some reductions in special drives
    {
      sourceClass: "B",
      targetClass: "C",
      trainingType: "SPECIAL_HIGHWAY",
      creditType: "REDUCE_HOURS",
      creditValue: 1,
    },
    {
      sourceClass: "B",
      targetClass: "C",
      trainingType: "SPECIAL_RURAL",
      creditType: "REDUCE_HOURS",
      creditValue: 1,
    },
  ];

  for (const rule of creditRules) {
    const sourceClassId = classMap.get(rule.sourceClass);
    const targetClassId = classMap.get(rule.targetClass);

    if (!sourceClassId || !targetClassId) {
      results.errors.push(`Classes not found: ${rule.sourceClass} or ${rule.targetClass}`);
      continue;
    }

    try {
      await createLicenseCreditRule({
        source_class_id: sourceClassId,
        target_class_id: targetClassId,
        training_type: rule.trainingType,
        credit_type: rule.creditType,
        credit_value: rule.creditValue,
      });
      results.creditRulesCreated++;
    } catch {
      // Already exists, skip
    }
  }

  return results;
}
