import asyncHandler from "express-async-handler";
import PriceListService, { PriceListItemService as PriceListItem, } from "../../services/db/fahrschule/priceLists.js";
const PriceListItemService = new PriceListItem();
// @desc Get all price lists
// @route GET api/v1/price_lists
// @access Private
const getPriceLists = asyncHandler(async (_, res) => {
    const records = await PriceListService.getAll();
    res.status(200).json(records);
});
// @desc Get single price list by ID
// @route GET api/v1/price_lists/:id
// @access Private
const getPriceList = asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (isNaN(id)) {
        res.status(400).json({ message: "Invalid ID format" });
    }
    const listExists = await PriceListService.exists(id);
    if (!listExists) {
        res.status(404).json({ message: "Price list not found" });
    }
    const record = await PriceListService.getById(id);
    res.status(200).json(record);
});
// @desc Create a new price list
// @route POST api/v1/price_list
// @access Public
const registerPriceList = asyncHandler(async (req, res) => {
    const payload = req.body;
    const newPriceList = await PriceListService.create(payload);
    res.status(201).json(newPriceList);
});
const updatePriceListController = asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (isNaN(id)) {
        res.status(400).json({ message: "Invalid ID format" });
    }
    const listExists = await PriceListService.exists(id);
    if (!listExists) {
        res.status(404).json({ message: `Price list with ID ${id} not found` });
    }
    const updatedPriceList = await PriceListService.update({ ...req.body, id });
    res.status(200).json(updatedPriceList);
});
// @desc Delete price list/s by IDs
// @route DELETE api/v1/price_lists
// @access Public
const deletePriceList = asyncHandler(async (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ message: "Invalid or missing IDs array" });
    }
    const invalidIds = ids.filter((id) => isNaN(Number(id)));
    if (invalidIds.length) {
        res
            .status(400)
            .json({ message: `Invalid ID(s): ${invalidIds.join(", ")}` });
    }
    const failedDeletes = [];
    for (const id of ids) {
        const exists = await PriceListService.exists(id);
        if (!exists) {
            failedDeletes.push(id);
        }
    }
    if (failedDeletes.length) {
        res.status(404).json({
            message: `Records not found for IDs: ${failedDeletes.join(", ")}`,
        });
    }
    const deletedRecords = await PriceListService.deleteByIds(ids);
    res.status(200).json({
        deleted: deletedRecords,
        message: ids.length > 1
            ? "Records deleted successfully!"
            : "Record deleted successfully!",
    });
});
export { registerPriceList, updatePriceListController as updatePriceList, deletePriceList, getPriceLists, getPriceList, };
// @desc Get all price list items
// @route GET api/v1/price_list_items
// @access Private
const getPriceListItems = asyncHandler(async (_, res) => {
    const records = await PriceListItemService.getAll();
    res.status(200).json(records);
});
// @desc Get single price list item by ID
// @route GET api/v1/price_list_items/:id
// @access Private
const getPriceListItem = asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (isNaN(id)) {
        res.status(400).json({ message: "Invalid ID format" });
        return;
    }
    const itemExists = await PriceListItemService.exists(id);
    if (!itemExists) {
        res.status(404).json({ message: "Price list item not found" });
        return;
    }
    const record = await PriceListItemService.getById(id);
    res.status(200).json(record);
});
// @desc Create a new price list item
// @route POST api/v1/price_list_items
// @access Public
const registerPriceListItem = asyncHandler(async (req, res) => {
    const payload = req.body;
    const newPriceListItem = await PriceListItemService.create(payload);
    res.status(201).json(newPriceListItem);
});
const updatePriceListItem = asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (isNaN(id)) {
        res.status(400).json({ message: "Invalid ID format" });
        return;
    }
    const itemExists = await PriceListItemService.exists(id);
    if (!itemExists) {
        res
            .status(404)
            .json({ message: `Price list item with ID ${id} not found` });
        return;
    }
    const updatedPriceListItem = await PriceListItemService.update({
        ...req.body,
        id,
    });
    res.status(200).json(updatedPriceListItem);
});
// @desc Delete price list items by IDs
// @route DELETE api/v1/price_list_items
// @access Public
const deletePriceListItems = asyncHandler(async (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ message: "Invalid or missing IDs array" });
        return;
    }
    const invalidIds = ids.filter((id) => isNaN(Number(id)));
    if (invalidIds.length) {
        res
            .status(400)
            .json({ message: `Invalid ID(s): ${invalidIds.join(", ")}` });
        return;
    }
    const failedDeletes = [];
    for (const id of ids) {
        const exists = await PriceListItemService.exists(id);
        if (!exists) {
            failedDeletes.push(id);
        }
    }
    if (failedDeletes.length) {
        res.status(404).json({
            message: `Records not found for IDs: ${failedDeletes.join(", ")}`,
        });
        return;
    }
    await PriceListItemService.deleteByIds(ids);
    res.status(200).json({
        deleted: ids.length,
        message: ids.length > 1
            ? "Records deleted successfully!"
            : "Record deleted successfully!",
    });
});
export { registerPriceListItem, updatePriceListItem, deletePriceListItems, getPriceListItems, getPriceListItem, };
//# sourceMappingURL=priceListController.js.map