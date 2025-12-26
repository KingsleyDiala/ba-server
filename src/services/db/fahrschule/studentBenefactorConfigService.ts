import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { CoverageType, Prisma } from "@prisma/client";

/**
 * Student Benefactor Config Service
 * Manages coverage rules and auto-charge settings for benefactor-student relationships
 */

const configInclude: Prisma.student_benefactor_configsInclude = {
  Student: true,
  Benefactor: true,
};

async function getStudentBenefactorConfigsService(studentId: string) {
  return prisma.student_benefactor_configs.findMany({
    where: { student_id: studentId, deleted_at: null },
    include: configInclude,
    orderBy: { priority: "asc" },
  });
}

async function getBenefactorStudentConfigsService(benefactorId: string) {
  return prisma.student_benefactor_configs.findMany({
    where: { benefactor_id: benefactorId, deleted_at: null },
    include: configInclude,
    orderBy: { created_at: "desc" },
  });
}

async function getStudentBenefactorConfigService(id: string) {
  const record = await prisma.student_benefactor_configs.findUnique({
    where: { id },
    include: configInclude,
  });
  if (!record) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor config"));
  }
  return record;
}

async function createStudentBenefactorConfigService(data: StudentBenefactorConfigCreateInput) {
  const student = await prisma.student.findUnique({ where: { id: data.student_id } });
  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  const benefactor = await prisma.benefactor.findUnique({ where: { id: data.benefactor_id } });
  if (!benefactor) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor"));
  }

  // Check for existing config
  const existing = await prisma.student_benefactor_configs.findFirst({
    where: { student_id: data.student_id, benefactor_id: data.benefactor_id, deleted_at: null },
  });
  if (existing) {
    throw new NotFoundError("A configuration for this student and benefactor already exists");
  }

  const config = await prisma.student_benefactor_configs.create({
    data: {
      id: uuidv4(),
      Student: { connect: { id: data.student_id } },
      Benefactor: { connect: { id: data.benefactor_id } },
      coverage_type: data.coverage_type,
      coverage_percentage: data.coverage_percentage ? new Decimal(data.coverage_percentage) : null,
      fixed_amount: data.fixed_amount ? new Decimal(data.fixed_amount) : null,
      max_amount: data.max_amount ? new Decimal(data.max_amount) : null,
      category_rules: data.category_rules,
      priority: data.priority ?? 1,
      is_active: data.is_active ?? true,
      valid_from: data.valid_from || new Date(),
      valid_until: data.valid_until,
    },
    include: configInclude,
  });

  return config;
}

async function updateStudentBenefactorConfigService(
  id: string,
  data: StudentBenefactorConfigUpdateInput
) {
  const existing = await prisma.student_benefactor_configs.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor config"));
  }

  const config = await prisma.student_benefactor_configs.update({
    where: { id },
    data: {
      ...(data.coverage_type !== undefined && { coverage_type: data.coverage_type }),
      ...(data.coverage_percentage !== undefined && {
        coverage_percentage: data.coverage_percentage
          ? new Decimal(data.coverage_percentage)
          : null,
      }),
      ...(data.fixed_amount !== undefined && {
        fixed_amount: data.fixed_amount ? new Decimal(data.fixed_amount) : null,
      }),
      ...(data.max_amount !== undefined && {
        max_amount: data.max_amount ? new Decimal(data.max_amount) : null,
      }),
      ...(data.category_rules !== undefined && { category_rules: data.category_rules }),
      ...(data.priority !== undefined && { priority: data.priority }),
      ...(data.is_active !== undefined && { is_active: data.is_active }),
      ...(data.valid_from !== undefined && { valid_from: data.valid_from }),
      ...(data.valid_until !== undefined && { valid_until: data.valid_until }),
    },
    include: configInclude,
  });

  return config;
}

async function deleteStudentBenefactorConfigService(id: string) {
  const existing = await prisma.student_benefactor_configs.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor config"));
  }

  await prisma.student_benefactor_configs.update({
    where: { id },
    data: { deleted_at: new Date() },
  });

  return true;
}

/**
 * Calculate how much a benefactor should cover for a given charge
 */
async function calculateBenefactorCoverage(
  studentId: string,
  amount: Decimal,
  category?: string
): Promise<BenefactorCoverageResult[]> {
  const now = new Date();

  const configs = await prisma.student_benefactor_configs.findMany({
    where: {
      student_id: studentId,
      is_active: true,
      deleted_at: null,
      valid_from: { lte: now },
      OR: [{ valid_until: null }, { valid_until: { gte: now } }],
    },
    include: { Benefactor: true },
    orderBy: { priority: "asc" },
  });

  const results: BenefactorCoverageResult[] = [];
  let remainingAmount = amount;

  for (const config of configs) {
    if (remainingAmount.isZero() || remainingAmount.isNegative()) {
      break;
    }

    let coverageAmount = new Decimal(0);

    // Check category rules if provided
    if (category && config.category_rules) {
      const rules = config.category_rules as Record<string, number>;
      if (rules[category] !== undefined) {
        coverageAmount = remainingAmount.times(new Decimal(rules[category]).dividedBy(100));
      } else {
        // Default behavior based on coverage_type
        coverageAmount = calculateCoverageByType(config, remainingAmount);
      }
    } else {
      coverageAmount = calculateCoverageByType(config, remainingAmount);
    }

    // Apply max amount limit
    if (config.max_amount && coverageAmount.greaterThan(config.max_amount)) {
      coverageAmount = config.max_amount;
    }

    if (coverageAmount.greaterThan(0)) {
      results.push({
        benefactorId: config.benefactor_id,
        benefactorName: config.Benefactor.name,
        amount: coverageAmount,
        configId: config.id,
      });
      remainingAmount = remainingAmount.minus(coverageAmount);
    }
  }

  return results;
}

function calculateCoverageByType(
  config: {
    coverage_type: CoverageType;
    coverage_percentage: Decimal | null;
    fixed_amount: Decimal | null;
  },
  amount: Decimal
): Decimal {
  switch (config.coverage_type) {
    case "FULL":
      return amount;
    case "PERCENTAGE":
      return config.coverage_percentage
        ? amount.times(config.coverage_percentage.dividedBy(100))
        : new Decimal(0);
    case "FIXED_AMOUNT":
      return config.fixed_amount ? Decimal.min(amount, config.fixed_amount) : new Decimal(0);
    default:
      return new Decimal(0);
  }
}

export {
  getStudentBenefactorConfigsService,
  getBenefactorStudentConfigsService,
  getStudentBenefactorConfigService,
  createStudentBenefactorConfigService,
  updateStudentBenefactorConfigService,
  deleteStudentBenefactorConfigService,
  calculateBenefactorCoverage,
};

export type StudentBenefactorConfigCreateInput = {
  student_id: string;
  benefactor_id: string;
  coverage_type: CoverageType;
  coverage_percentage?: Decimal | number;
  fixed_amount?: Decimal | number;
  max_amount?: Decimal | number;
  category_rules?: Record<string, number>;
  priority?: number;
  is_active?: boolean;
  valid_from?: Date;
  valid_until?: Date;
};

export type StudentBenefactorConfigUpdateInput = {
  coverage_type?: CoverageType;
  coverage_percentage?: Decimal | number | null;
  fixed_amount?: Decimal | number | null;
  max_amount?: Decimal | number | null;
  category_rules?: Record<string, number> | null;
  priority?: number;
  is_active?: boolean;
  valid_from?: Date;
  valid_until?: Date | null;
};

export type BenefactorCoverageResult = {
  benefactorId: string;
  benefactorName: string;
  amount: Decimal;
  configId: string;
};
