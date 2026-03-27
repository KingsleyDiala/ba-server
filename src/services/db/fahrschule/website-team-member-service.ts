import { Prisma } from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { NotFoundError } from "@/middleware/appError.js";

const teamMemberInclude: Prisma.WebsiteTeamMemberInclude = {
  image: true,
};

export type CreateTeamMemberData = {
  name: string;
  role: string;
  section: string;
  bio_de?: string | null;
  bio_en?: string | null;
  email?: string | null;
  phone?: string | null;
  image_id?: string | null;
  sort_order?: number;
  is_active?: boolean;
};

export type UpdateTeamMemberData = Partial<CreateTeamMemberData>;

/**
 * Get active team members for public website, optionally filtered by section
 */
async function getActiveTeamMembers(section?: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const where: Prisma.WebsiteTeamMemberWhereInput = {
    is_active: true,
    deleted_at: null,
  };

  if (section) {
    where.section = section;
  }

  return client.websiteTeamMember.findMany({
    where,
    include: teamMemberInclude,
    orderBy: [{ section: "asc" }, { sort_order: "asc" }],
  });
}

/**
 * Get all team members for admin (including inactive, excluding deleted)
 */
async function getAllTeamMembers(tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteTeamMember.findMany({
    where: {
      deleted_at: null,
    },
    include: teamMemberInclude,
    orderBy: [{ section: "asc" }, { sort_order: "asc" }],
  });
}

/**
 * Create a new team member
 */
async function createTeamMember(data: CreateTeamMemberData, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  return client.websiteTeamMember.create({
    data: {
      name: data.name,
      role: data.role,
      section: data.section,
      bio_de: data.bio_de ?? null,
      bio_en: data.bio_en ?? null,
      email: data.email ?? null,
      phone: data.phone ?? null,
      image_id: data.image_id ?? null,
      sort_order: data.sort_order ?? 0,
      is_active: data.is_active ?? true,
    },
    include: teamMemberInclude,
  });
}

/**
 * Update an existing team member
 */
async function updateTeamMember(
  id: string,
  data: UpdateTeamMemberData,
  tx?: Prisma.TransactionClient
) {
  const client = tx || prisma;

  const existing = await client.websiteTeamMember.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Team member not found");
  }

  return client.websiteTeamMember.update({
    where: { id },
    data,
    include: teamMemberInclude,
  });
}

/**
 * Soft delete a team member
 */
async function deleteTeamMember(id: string, tx?: Prisma.TransactionClient) {
  const client = tx || prisma;

  const existing = await client.websiteTeamMember.findFirst({
    where: { id, deleted_at: null },
  });

  if (!existing) {
    throw new NotFoundError("Team member not found");
  }

  return client.websiteTeamMember.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}

export {
  getActiveTeamMembers,
  getAllTeamMembers,
  createTeamMember,
  updateTeamMember,
  deleteTeamMember,
};
