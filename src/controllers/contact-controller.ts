import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  getAllContacts,
  getContact,
  createContact,
  updateContact,
  deleteContacts,
  toggleFavorite,
  addEntityLink,
  removeEntityLink,
  addGuardianLink,
  removeGuardianLink,
  checkDuplicates,
  getContactStats,
} from "../services/db/fahrschule/contact-service.js";
import { getCustomersForContactService } from "../services/db/standalone/customerService.js";
import {
  getAllTags,
  getTag,
  createTag,
  updateTag,
  deleteTag,
  deleteTags,
  setContactTags,
  createPredefinedTags,
} from "../services/db/fahrschule/contact-tag-service.js";
import {
  getLanguageFromReq,
  createResponseMessages,
} from "../utils/response-translation-helper.js";
import { ContactFilters, ContactListOptions } from "../services/db/fahrschule/contact-service.js";

// =============================================================================
// Contact Controllers
// =============================================================================

/**
 * Get all contacts with pagination and filtering
 */
export const getContacts = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const {
    search,
    is_favorite,
    tag_ids,
    branch_id,
    has_entity_link,
    entity_type,
    letter,
    include_archived,
    page,
    limit,
    sortBy,
    sortOrder,
  } = req.query;

  const filters: ContactFilters = {
    search: search as string,
    is_favorite: is_favorite === "true" ? true : is_favorite === "false" ? false : undefined,
    tag_ids: tag_ids ? (tag_ids as string).split(",") : undefined,
    branch_id: branch_id as string,
    has_entity_link:
      has_entity_link === "true" ? true : has_entity_link === "false" ? false : undefined,
    entity_type: entity_type as any,
    letter: letter as string,
    include_archived: include_archived === "true",
  };

  const options: ContactListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 50,
    sortBy: sortBy as any,
    sortOrder: sortOrder as any,
  };

  const result = await getAllContacts(options);

  res.status(200).json({
    success: true,
    message: rm.contact.contactsRetrieved(),
    data: result.data,
    pagination: result.pagination,
  });
});

/**
 * Get a single contact by ID
 */
export const getContactById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const contact = await getContact(id);

  res.status(200).json({
    success: true,
    message: rm.contact.contactRetrieved(),
    data: contact,
  });
});

/**
 * Create a new contact
 */
export const createNewContact = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const contact = await createContact(req.body);

  res.status(201).json({
    success: true,
    message: rm.contact.contactCreated(),
    data: contact,
  });
});

/**
 * Update an existing contact
 */
export const updateExistingContact = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const contact = await updateContact(id, req.body);

  res.status(200).json({
    success: true,
    message: rm.contact.contactUpdated(),
    data: contact,
  });
});

/**
 * Delete contacts (bulk delete)
 */
export const deleteContactsBulk = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { ids } = req.body;
  const result = await deleteContacts(ids);

  res.status(200).json({
    success: true,
    message: rm.contact.contactsDeleted(result.count),
    data: { deletedCount: result.count },
  });
});

/**
 * Delete a single contact
 */
export const deleteSingleContact = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  await deleteContacts([id]);

  res.status(200).json({
    success: true,
    message: rm.contact.contactDeleted(),
  });
});

/**
 * Toggle contact favorite status
 */
export const toggleContactFavorite = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const contact = await toggleFavorite(id);

  res.status(200).json({
    success: true,
    message: contact.is_favorite
      ? rm.contact.addedToFavorites()
      : rm.contact.removedFromFavorites(),
    data: contact,
  });
});

/**
 * Check for duplicate contacts
 */
export const checkContactDuplicates = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const result = await checkDuplicates(req.body);

  res.status(200).json({
    success: true,
    message: result.hasDuplicates
      ? rm.contact.duplicatesFound(result.duplicates.length)
      : rm.contact.noDuplicatesFound(),
    data: result,
  });
});

/**
 * Get contact statistics
 */
export const getContactStatistics = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { branch_id } = req.query;
  const stats = await getContactStats(branch_id as string);

  res.status(200).json({
    success: true,
    message: rm.contact.statsRetrieved(),
    data: stats,
  });
});

// =============================================================================
// Entity Link Controllers
// =============================================================================

/**
 * Add an entity link to a contact
 */
export const addContactEntityLink = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { contactId } = req.params;
  const contact = await addEntityLink(contactId, req.body);

  res.status(201).json({
    success: true,
    message: rm.contact.entityLinkAdded(),
    data: contact,
  });
});

/**
 * Remove an entity link from a contact
 */
export const removeContactEntityLink = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { contactId, linkId } = req.params;
  const contact = await removeEntityLink(contactId, linkId);

  res.status(200).json({
    success: true,
    message: rm.contact.entityLinkRemoved(),
    data: contact,
  });
});

// =============================================================================
// Guardian Link Controllers
// =============================================================================

/**
 * Add a guardian link to a contact
 */
export const addContactGuardianLink = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { contactId } = req.params;
  const contact = await addGuardianLink(contactId, req.body);

  res.status(201).json({
    success: true,
    message: rm.contact.guardianLinkAdded(),
    data: contact,
  });
});

/**
 * Remove a guardian link from a contact
 */
export const removeContactGuardianLink = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { contactId, linkId } = req.params;
    const contact = await removeGuardianLink(contactId, linkId);

    res.status(200).json({
      success: true,
      message: rm.contact.guardianLinkRemoved(),
      data: contact,
    });
  }
);

// =============================================================================
// Tag Controllers
// =============================================================================

/**
 * Get all tags
 */
export const getContactTags = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { search, branch_id, include_deleted } = req.query;

  const tags = await getAllTags({
    search: search as string,
    branch_id: branch_id as string,
    include_deleted: include_deleted === "true",
  });

  res.status(200).json({
    success: true,
    message: rm.contact.tagsRetrieved(),
    data: tags,
  });
});

/**
 * Get a single tag by ID
 */
export const getContactTagById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const tag = await getTag(id);

  res.status(200).json({
    success: true,
    message: rm.contact.tagRetrieved(),
    data: tag,
  });
});

/**
 * Create a new tag
 */
export const createNewTag = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const tag = await createTag(req.body);

  res.status(201).json({
    success: true,
    message: rm.contact.tagCreated(),
    data: tag,
  });
});

/**
 * Update an existing tag
 */
export const updateExistingTag = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const tag = await updateTag(id, req.body);

  res.status(200).json({
    success: true,
    message: rm.contact.tagUpdated(),
    data: tag,
  });
});

/**
 * Delete a single tag
 */
export const deleteSingleTag = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  await deleteTag(id);

  res.status(200).json({
    success: true,
    message: rm.contact.tagDeleted(),
  });
});

/**
 * Delete tags (bulk delete)
 */
export const deleteTagsBulk = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { ids } = req.body;
  const result = await deleteTags(ids);

  res.status(200).json({
    success: true,
    message: rm.contact.tagsDeleted(result.count),
    data: { deletedCount: result.count },
  });
});

/**
 * Set tags for a contact
 */
export const setContactTagsHandler = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { contactId } = req.params;
  const { tag_ids } = req.body;

  await setContactTags(contactId, tag_ids);
  const contact = await getContact(contactId);

  res.status(200).json({
    success: true,
    message: rm.contact.tagsUpdated(),
    data: contact,
  });
});

/**
 * Create predefined tags for a branch
 */
export const createPredefinedTagsHandler = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { branch_id } = req.body;
    const tags = await createPredefinedTags(branch_id);

    res.status(201).json({
      success: true,
      message: rm.contact.predefinedTagsCreated(tags.length),
      data: tags,
    });
  }
);

/**
 * Get customers linked to a contact (for standalone invoicing)
 */
export const getContactCustomers = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const { contactId } = req.params;

  const customers = await getCustomersForContactService(contactId, language);

  res.status(200).json({
    success: true,
    data: customers,
  });
});
