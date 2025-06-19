import { PriceList, PriceListItem } from "@prisma/client";
import { PriceListEntryType, PriceListEntryCategory } from "@prisma/client";
import prisma from "../../../prismaClient.js";

class PriceListService {
  // Fetch all price lists with related data
  async getAll(): Promise<PriceList[]> {
    return await prisma.priceList.findMany({
      where: { deleted_at: null },
      include: {
        items: true,
        _count: { select: { students: true, items: true } },
      },
      orderBy: { created_at: "asc" },
    });
  }

  // Fetch a single price list by ID with related data
  async getById(id: string): Promise<PriceList> {
    return await prisma.priceList.findUnique({
      where: { id, deleted_at: null },
      include: { items: true },
    });
  }

  // Update a price list and connect related items and students if provided
  async update(
    data: Partial<PriceList & { items?: string[]; students?: string[] }>
  ): Promise<PriceList> {
    return await prisma.priceList.update({
      where: { id: data.id },
      data: {
        name: data.name || undefined,
        is_standard: data.is_standard || undefined,
        items: data.items
          ? { set: data.items.map((x) => ({ id: x })) }
          : undefined,
        students: data.students
          ? { set: data.students.map((x) => ({ id: x })) }
          : undefined,
      },
      include: { items: true },
    });
  }

  // Create a new price list with optional related items and students
  async create(data: {
    name: string;
    is_standard?: boolean;
    items?: string[];
    students?: string[];
  }): Promise<PriceList> {
    return await prisma.priceList.create({
      data: {
        name: data.name,
        is_standard: data.is_standard || false,
        items: data.items
          ? { connect: data.items.map((x) => ({ id: x })) }
          : undefined,
        students: data.students
          ? { connect: data.students.map((x) => ({ id: x })) }
          : undefined,
      },
      include: { items: true },
    });
  }

  // Delete price lists by IDs in a transaction
  async deleteByIds(ids: string[]) {
    await prisma.$transaction(async (prisma) => {
      await prisma.priceList.updateMany({
        where: { id: { in: ids } },
        data: { deleted_at: new Date() },
      });
    });
    return true;
  }

  // Check if a price list exists by ID
  async exists(id: string): Promise<boolean> {
    const record = await prisma.priceList.findUnique({ where: { id } });
    return !!record;
  }
}

export default new PriceListService();

class PriceListItemService {
  // Fetch all price list items with related data
  async getAll(): Promise<PriceListItem[]> {
    return await prisma.priceListItem.findMany({
      where: { deleted_at: null },
      orderBy: { created_at: "desc" },
      include: {
        class: true,
        tax_rate: true,
        entry_type: true,
        price_list: true,
      },
    });
  }

  // Fetch a single price list item by ID
  async getById(id: string): Promise<PriceListItem> {
    const item = await prisma.priceListItem.findUnique({
      where: { id, deleted_at: null },
      include: {
        class: true,
        tax_rate: true,
        entry_type: true,
        price_list: true,
      },
    });
    if (!item) {
      throw new Error(`Price list item with ID ${id} not found.`);
    }
    return item;
  }

  // Update a price list item
  async update(data: Partial<PriceListItem>): Promise<PriceListItem> {
    // Create a new data object to handle conditional connections
    const updateData = {
      ...(data.class_id ? { class: { connect: { id: data.class_id } } } : {}),
      ...(data.entry_type_id
        ? { entry_type: { connect: { id: data.entry_type_id } } }
        : {}),
      ...(data.tax_rate_id
        ? { tax_rate: { connect: { id: data.tax_rate_id } } }
        : {}),
      ...(data.price_list_id
        ? { price_list: { connect: { id: data.price_list_id } } }
        : {}),
      description: data.description || undefined,
      main_class_price: data.main_class_price || undefined,
      additional_class_price: data.additional_class_price || undefined,
      upgrade_price: data.upgrade_price || undefined,
      status: data.status || undefined,
      archived_at: data.archived_at,
      deleted_at: data.deleted_at,
      created_at: data.created_at || undefined,
      print_contract: data.print_contract,
    };

    return await prisma.priceListItem.update({
      where: { id: data.id },
      data: updateData,
      include: {
        class: true,
        tax_rate: true,
        entry_type: true,
        price_list: true,
      },
    });
  }

  // Create a new price list item
  async create(data: {
    class_id: string;
    entry_type_id: string;
    description: string;
    main_class_price: number;
    additional_class_price?: number;
    upgrade_price?: number;
    tax_rate_id: string;
    status?: string;
    price_list_id: string;
    print_contract: boolean;
  }): Promise<PriceListItem> {
    return await prisma.priceListItem.create({
      data: {
        class: { connect: { id: data.class_id } },
        entry_type: { connect: { id: data.entry_type_id } },
        description: data.description,
        main_class_price: data.main_class_price || 0,
        additional_class_price: data.additional_class_price || 0,
        upgrade_price: data.upgrade_price || 0,
        status: data.status || "Aktiv", // Default status
        price_list: { connect: { id: data.price_list_id } },
        tax_rate: { connect: { id: data.tax_rate_id } },
        print_contract: data.print_contract,
      },
      include: {
        class: true,
        tax_rate: true,
        entry_type: true,
        price_list: true,
      },
    });
  }

  // Delete price list items by IDs in a transaction
  async deleteByIds(ids: string[]): Promise<boolean> {
    await prisma.$transaction(async (prisma) => {
      await prisma.priceListItem.deleteMany({ where: { id: { in: ids } } });
    });
    return true;
  }

  // Check if a price list item exists by ID
  async exists(id: string): Promise<boolean> {
    const record = await prisma.priceListItem.findUnique({ where: { id } });
    return !!record;
  }
}

export { PriceListItemService };

class PriceListEntryTypeService {
  // Get all entry types, with optional filters
  async getAll(filters?: {
    id?: string;
    category?: PriceListEntryCategory;
    categories?: PriceListEntryCategory[];
    name?: string;
    search?: string;
    includeItems?: boolean;
  }): Promise<PriceListEntryType[]> {
    const where: any = { deleted_at: null };

    if (filters?.id) where.id = filters.id;
    if (filters?.category) where.category = filters.category;
    if (filters?.categories && filters.categories.length > 0) {
      where.category = { in: filters.categories };
    }
    if (filters?.name) {
      where.name = { contains: filters.name, mode: "insensitive" };
    }
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    return prisma.priceListEntryType.findMany({
      where,
      orderBy: { created_at: "asc" },
      include: filters?.includeItems ? { price_list_items: true } : undefined,
    });
  }

  // Get a single entry type by ID
  async getById(id: string): Promise<PriceListEntryType | null> {
    return await prisma.priceListEntryType.findUnique({
      where: { id, deleted_at: null },
      include: { price_list_items: true },
    });
  }

  // Create a new entry type
  async create(data: {
    name: string;
    description?: string;
    category?: PriceListEntryCategory;
  }): Promise<PriceListEntryType> {
    return prisma.priceListEntryType.create({
      data: {
        name: data.name,
        description: data.description,
        category: data.category || "SONSTIGE",
      },
    });
  }

  // Update an entry type
  async update(
    id: string,
    data: Partial<{
      name: string;
      description: string;
      category: PriceListEntryCategory;
      archived_at: Date;
      deleted_at: Date;
    }>
  ): Promise<PriceListEntryType> {
    return prisma.priceListEntryType.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        category: data.category,
        archived_at: data.archived_at,
        deleted_at: data.deleted_at,
      },
    });
  }

  // Soft delete (set deleted_at)
  async delete(id: string): Promise<boolean> {
    await prisma.priceListEntryType.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return true;
  }

  // Check if an entry type exists by ID
  async exists(id: string): Promise<boolean> {
    const record = await prisma.priceListEntryType.findUnique({
      where: { id },
    });
    return !!record;
  }
}

const priceListEntryTypeService = new PriceListEntryTypeService();
export { priceListEntryTypeService };
