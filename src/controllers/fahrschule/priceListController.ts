import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import PriceListService, {
  priceListEntryTypeService,
  PriceListItemService as PriceListItem,
} from "@/services/db/fahrschule/priceLists.js";
import { PrismaClient, PriceListItemStatus } from "@prisma/client";
import { NotFoundError } from "@/middleware/appError.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

const PriceListItemService = new PriceListItem();
const prisma = new PrismaClient();

// Request body interface for creating and updating a Price List
interface IPriceListBody {
  name: string;
  is_standard?: boolean;
  archived_at?: Date | null;
  deleted_at?: Date | null;
}

// @desc Get all price lists
// @route GET api/v1/price_lists
// @access Private
const getPriceLists: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const records = await PriceListService.getAll();
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

// @desc Get single price list by ID
// @route GET api/v1/price_lists/:id
// @access Private
const getPriceList: RequestHandler<{ id: string }> = asyncHandler(async (req, res, next) => {
  try {
    const id = req.params.id;
    const listExists = await PriceListService.exists(id);
    if (!listExists) {
      throw new NotFoundError("Price list not found");
    }
    const record = await PriceListService.getById(id);
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc Create a new price list
// @route POST api/v1/price_list
// @access Public
const registerPriceList: RequestHandler<{}, {}, IPriceListBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const payload = req.body;
      const newPriceList = await prisma.$transaction(async transaction => {
        if (payload.is_standard) {
          await transaction.priceList.updateMany({
            where: { is_standard: true },
            data: { is_standard: false },
          });
        }
        return transaction.priceList.create({ data: payload });
      });
      res.status(201).json(newPriceList);
    } catch (error) {
      next(error);
    }
  }
);

// @desc Update price list
// @route PATCH api/v1/price_lists/:id
// @access Private
interface UpdatePriceListBody {
  name?: string;
  is_standard?: boolean;
  archived_at?: Date | null;
  deleted_at?: Date | null;
}
const updatePriceListController: RequestHandler<{ id: string }, {}, UpdatePriceListBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const id = req.params.id;
      const listExists = await PriceListService.exists(id);
      if (!listExists) {
        throw new NotFoundError(`Price list with ID ${id} not found`);
      }
      const updatedPriceList = await prisma.$transaction(async transaction => {
        if (req.body.is_standard) {
          await transaction.priceList.updateMany({
            where: { is_standard: true },
            data: { is_standard: false },
          });
        }
        const priceList = await transaction.priceList.findUnique({
          where: { id },
        });
        if (req.body?.archived_at && !priceList.archived_at) {
          await transaction.priceListItem.updateMany({
            where: { price_list_id: id },
            data: { archived_at: new Date(), status: PriceListItemStatus.ARCHIVIERT },
          });
        } else if (!req.body?.archived_at && priceList.archived_at) {
          await transaction.priceListItem.updateMany({
            where: { price_list_id: id },
            data: { archived_at: null, status: PriceListItemStatus.AKTIV },
          });
        }
        const newPriceList = await transaction.priceList.update({
          where: { id: req.params.id },
          data: req.body,
        });
        return newPriceList;
      });
      res.status(200).json(updatedPriceList);
    } catch (error) {
      next(error);
    }
  });

// @desc Delete price list/s by IDs
// @route DELETE api/v1/price_lists
// @access Public
const deletePriceList: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new NotFoundError("Invalid or missing IDs array");
    }
    const invalidIds = ids.filter((id: any) => isNaN(Number(id)));
    if (invalidIds.length) {
      throw new NotFoundError(`Invalid ID(s): ${invalidIds.join(", ")}`);
    }
    const failedDeletes = [];
    for (const id of ids) {
      const exists = await PriceListService.exists(id);
      if (!exists) {
        failedDeletes.push(id);
      }
    }
    if (failedDeletes.length) {
      throw new NotFoundError(`Records not found for IDs: ${failedDeletes.join(", ")}`);
    }
    const deletedRecords = await PriceListService.deleteByIds(ids);
    res.status(200).json({
      deleted: deletedRecords,
      message: ids.length > 1 ? rm.general.recordsDeleted() : rm.general.recordDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerPriceList,
  updatePriceListController as updatePriceList,
  deletePriceList,
  getPriceLists,
  getPriceList,
};

// PRICE ITEMS CONTROLLER

// Request body interface for creating and updating a Price List Item
interface IPriceListItemBody {
  class_id: string;
  entry_type_id: string;
  description: string;
  main_class_price: number;
  additional_class_price?: number;
  upgrade_price?: number;
  tax_rate_id: string;
  status?: PriceListItemStatus;
  archived_at?: Date | null;
  deleted_at?: Date | null;
  price_list_id: string;
  print_contract: boolean;
}

// @desc Get all price list items
// @route GET api/v1/price-lists/items
// @access Private
const getPriceListItems: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const records = await PriceListItemService.getAll();
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

// @desc Get single price list item by ID
// @route GET api/v1/price-lists/items/:id
// @access Private
const getPriceListItem: RequestHandler<{ id: string }> = asyncHandler(async (req, res, next) => {
  try {
    const id = req.params.id;
    const itemExists = await PriceListItemService.exists(id);
    if (!itemExists) {
      throw new NotFoundError("Price list item not found");
    }
    const record = await PriceListItemService.getById(id);
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc Create a new price list item
// @route POST api/v1/price_list_items
// @access Public
const registerPriceListItem: RequestHandler<{}, {}, IPriceListItemBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const payload = req.body;
      const newPriceListItem = await PriceListItemService.create(payload);
      res.status(201).json(newPriceListItem);
    } catch (error) {
      next(error);
    }
  }
);

// @desc Update price list item
// @route PATCH api/v1/price_list_items/:id
// @access Private
interface UpdatePriceListItemBody {
  class_id?: string;
  entry_type_id?: string;
  description?: string;
  main_class_price?: number;
  additional_class_price?: number;
  upgrade_price?: number;
  tax_rate_id?: string;
  status?: PriceListItemStatus;
  archived_at?: Date | null;
  deleted_at?: Date | null;
  print_contract: boolean;
}

const updatePriceListItem: RequestHandler<{ id: string }, {}, UpdatePriceListItemBody> =
  asyncHandler(async (req, res, next) => {
    try {
      const id = req.params.id;
      const itemExists = await PriceListItemService.exists(id);
      if (!itemExists) {
        throw new NotFoundError(`Price list item with ID ${id} not found`);
      }
      const updatedPriceListItem = await PriceListItemService.update({
        ...req.body,
        id,
      });
      res.status(200).json(updatedPriceListItem);
    } catch (error) {
      next(error);
    }
  });

// @desc Delete price list items by IDs
// @route DELETE api/v1/price_list_items
// @access Public
const deletePriceListItems: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new NotFoundError("Invalid or missing IDs array");
    }
    const invalidIds = ids.filter((id: any) => isNaN(Number(id)));
    if (invalidIds.length) {
      throw new NotFoundError(`Invalid ID(s): ${invalidIds.join(", ")}`);
    }
    const failedDeletes = [];
    for (const id of ids) {
      const exists = await PriceListItemService.exists(id);
      if (!exists) {
        failedDeletes.push(id);
      }
    }
    if (failedDeletes.length) {
      throw new NotFoundError(`Records not found for IDs: ${failedDeletes.join(", ")}`);
    }
    await PriceListItemService.deleteByIds(ids);
    res.status(200).json({
      deleted: ids.length,
      message: ids.length > 1 ? rm.general.recordsDeleted() : rm.general.recordDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerPriceListItem,
  updatePriceListItem,
  deletePriceListItems,
  getPriceListItems,
  getPriceListItem,
};

// @desc Get all price list entry types (with optional filters)
// @route GET api/v1/price-list-entry-types
// @access Private
const getPriceListEntryTypes: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { category, categories, name, search, includeItems } = req.query;
    const filters: any = {};
    if (category) {
      filters.category = category;
    }
    if (categories) {
      filters.categories = Array.isArray(categories) ? categories : String(categories).split(",");
    }
    if (name) {
      filters.name = String(name);
    }
    if (search) {
      filters.search = String(search);
    }
    if (includeItems !== undefined) {
      filters.includeItems = includeItems === "true";
    }
    const records = await priceListEntryTypeService.getAll(filters);
    res.status(200).json(records);
  } catch (error) {
    next(error);
  }
});

// @desc Create a new price list entry type
// @route POST api/v1/price-list-entry-types
// @access Private
const registerPriceListEntryType: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { name, description, category } = req.body;
    const record = await priceListEntryTypeService.create({
      name,
      description,
      category,
    });
    res.status(201).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc Update a price list entry type
// @route PATCH api/v1/price-list-entry-types/:id
// @access Private
const updatePriceListEntryType: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const exists = await priceListEntryTypeService.exists(id);
    if (!exists) {
      throw new NotFoundError(`Entry type with ID ${id} not found`);
    }
    const updated = await priceListEntryTypeService.update(id, req.body);
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
});

// @desc Soft delete a price list entry type
// @route DELETE api/v1/price-list-entry-types/:id
// @access Private
const deletePriceListEntryType: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const exists = await priceListEntryTypeService.exists(id);
    if (!exists) {
      throw new NotFoundError(`Entry type with ID ${id} not found`);
    }
    await priceListEntryTypeService.delete(id);
    res.status(200).json({ message: rm.general.entryTypeDeleted() });
  } catch (error) {
    next(error);
  }
});

export {
  getPriceListEntryTypes,
  registerPriceListEntryType,
  updatePriceListEntryType,
  deletePriceListEntryType,
};
