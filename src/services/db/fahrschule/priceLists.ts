import {
  PriceList,
  PriceListItem,
  PriceListEntryType,
  PriceListEntryCategory,
  PriceListItemStatus,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";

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
        items: data.items ? { set: data.items.map(x => ({ id: x })) } : undefined,
        students: data.students ? { set: data.students.map(x => ({ id: x })) } : undefined,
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
        items: data.items ? { connect: data.items.map(x => ({ id: x })) } : undefined,
        students: data.students ? { connect: data.students.map(x => ({ id: x })) } : undefined,
      },
      include: { items: true },
    });
  }

  // Delete price lists by IDs in a transaction
  async deleteByIds(ids: string[]) {
    await prisma.$transaction(async prisma => {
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
  // Fetch all price list items with related data (only for active classes)
  async getAll(): Promise<PriceListItem[]> {
    return await prisma.priceListItem.findMany({
      where: {
        deleted_at: null,
        class: {
          is_active: true,
          deleted_at: null,
        },
      },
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
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Price list item"));
    }
    return item;
  }

  // Update a price list item
  async update(data: Partial<PriceListItem>): Promise<PriceListItem> {
    if (!data.id) {
      throw new BadRequestError(serviceMessages.validation.idRequired("price list item"));
    }

    // Fetch the existing record to get current entry_type_id, class_id, price_list_id if not provided in update
    const existing = await prisma.priceListItem.findUnique({
      where: { id: data.id, deleted_at: null },
      include: { entry_type: true, class: true, price_list: true },
    });

    if (!existing) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Price list item"));
    }

    const entry_type_id = data.entry_type_id ?? existing.entry_type_id;
    const class_id = data.class_id ?? existing.class_id;
    const price_list_id = data.price_list_id ?? existing.price_list_id;

    // Check for duplicates (excluding the current record)
    const duplicate = await prisma.priceListItem.findFirst({
      where: {
        id: { not: data.id },
        entry_type_id,
        class_id,
        price_list_id,
        deleted_at: null,
      },
    });

    if (duplicate) {
      throw new ConflictError(
        `Der ${existing.entry_type.name} Preis wurde bereits für die Klasse ${existing.class.name} in dieser Preisliste (${existing.price_list.name}) erstellt`
      );
    }
    // Create a new data object to handle conditional connections
    const updateData = {
      ...(data.class_id ? { class: { connect: { id: data.class_id } } } : {}),
      ...(data.entry_type_id ? { entry_type: { connect: { id: data.entry_type_id } } } : {}),
      ...(data.tax_rate_id ? { tax_rate: { connect: { id: data.tax_rate_id } } } : {}),
      ...(data.price_list_id ? { price_list: { connect: { id: data.price_list_id } } } : {}),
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
    status?: PriceListItemStatus;
    price_list_id: string;
    print_contract: boolean;
  }): Promise<PriceListItem> {
    const { class_id, entry_type_id, price_list_id } = data;
    const priceList = await prisma.priceList.findUnique({
      where: { id: price_list_id, deleted_at: null },
    });
    if (!priceList) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Price list"));
    }
    if (priceList.archived_at) {
      throw new BadRequestError(
        `Die Preisliste (${priceList.name}) ist archiviert und kann nicht bearbeitet werden.`
      );
    }
    // Check for duplicates before creating
    const duplicate = await prisma.priceListItem.findFirst({
      where: {
        entry_type_id,
        class_id,
        price_list_id,
        deleted_at: null,
      },
    });

    if (duplicate) {
      // Fetch related names for error message
      const [entryType, classObj, priceList] = await Promise.all([
        prisma.priceListEntryType.findUnique({ where: { id: entry_type_id } }),
        prisma.class.findUnique({ where: { id: class_id } }),
        prisma.priceList.findUnique({ where: { id: price_list_id } }),
      ]);
      throw new ConflictError(
        `Der ${entryType?.name ?? "Unbekannt"} Preis wurde bereits für die Klasse ${
          classObj?.name ?? "Unbekannt"
        } in dieser Preisliste (${priceList?.name ?? "Unbekannt"}) erstellt`
      );
    }
    return await prisma.priceListItem.create({
      data: {
        class: { connect: { id: data.class_id } },
        entry_type: { connect: { id: data.entry_type_id } },
        description: data.description,
        main_class_price: data.main_class_price || 0,
        additional_class_price: data.additional_class_price || 0,
        upgrade_price: data.upgrade_price || 0,
        status: data.status || PriceListItemStatus.ACTIVE, // Default status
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
    await prisma.$transaction(async prisma => {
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

    if (filters?.id) {
      where.id = filters.id;
    }
    if (filters?.category) {
      where.category = filters.category;
    }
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
      include: filters?.includeItems
        ? {
            price_list_items: {
              where: {
                deleted_at: null,
                status: "ACTIVE",
              },
              include: {
                class: true,
                price_list: true,
              },
            },
          }
        : undefined,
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
        category: data.category || "OTHER",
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
