import express from "express";
import {
  getContacts,
  getContactById,
  createNewContact,
  updateExistingContact,
  deleteContactsBulk,
  deleteSingleContact,
  toggleContactFavorite,
  checkContactDuplicates,
  getContactStatistics,
  addContactEntityLink,
  removeContactEntityLink,
  addContactGuardianLink,
  removeContactGuardianLink,
  getContactTags,
  getContactTagById,
  createNewTag,
  updateExistingTag,
  deleteSingleTag,
  deleteTagsBulk,
  setContactTagsHandler,
  createPredefinedTagsHandler,
  getContactCustomers,
} from "../controllers/contact-controller.js";
import {
  authenticateAccount,
  authorizeAccountPermissions,
} from "../middleware/account-auth-middleware.js";
import {
  validateCreateContact,
  validateUpdateContact,
  validateContactListQuery,
  validateBulkDelete,
  validateDuplicateCheck,
  validateEntityLink,
  validateGuardianLink,
  validateCreateTag,
  validateUpdateTag,
  validateTagListQuery,
  validateSetTags,
  validateIdParam,
  validateContactIdParam,
  validateLinkIdParam,
} from "../middleware/validators/contact-validators.js";
import { customLimiter } from "../middleware/rateLimiterMiddlware.js";

const router = express.Router();

// =============================================================================
// Contact Routes
// =============================================================================

// Get all contacts with pagination and filtering
router.get(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("READ_CONTACTS"),
  validateContactListQuery,
  getContacts
);

// Get contact statistics
router.get(
  "/stats",
  authenticateAccount,
  authorizeAccountPermissions("READ_CONTACTS"),
  getContactStatistics
);

// Check for duplicate contacts
router.post(
  "/check-duplicates",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_CONTACTS"),
  validateDuplicateCheck,
  checkContactDuplicates
);

// Bulk delete contacts
router.post(
  "/bulk-delete",
  authenticateAccount,
  authorizeAccountPermissions("DELETE_CONTACTS"),
  customLimiter,
  validateBulkDelete,
  deleteContactsBulk
);

// Create a new contact
router.post(
  "/",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_CONTACTS"),
  validateCreateContact,
  createNewContact
);

// Get a single contact by ID
router.get(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_CONTACTS"),
  validateIdParam,
  getContactById
);

// Update an existing contact
router.patch(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateIdParam,
  validateUpdateContact,
  updateExistingContact
);

// Delete a single contact
router.delete(
  "/:id",
  authenticateAccount,
  authorizeAccountPermissions("DELETE_CONTACTS"),
  validateIdParam,
  deleteSingleContact
);

// Toggle contact favorite status
router.post(
  "/:id/favorite",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateIdParam,
  toggleContactFavorite
);

// =============================================================================
// Entity Link Routes
// =============================================================================

// Add an entity link to a contact
router.post(
  "/:contactId/links",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateContactIdParam,
  validateEntityLink,
  addContactEntityLink
);

// Remove an entity link from a contact
router.delete(
  "/:contactId/links/:linkId",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateLinkIdParam,
  removeContactEntityLink
);

// Get customers linked to this contact (standalone invoicing)
router.get(
  "/:contactId/customers",
  authenticateAccount,
  authorizeAccountPermissions("READ_CONTACTS"),
  validateContactIdParam,
  getContactCustomers
);

// =============================================================================
// Guardian Link Routes
// =============================================================================

// Add a guardian link to a contact
router.post(
  "/:contactId/guardians",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateContactIdParam,
  validateGuardianLink,
  addContactGuardianLink
);

// Remove a guardian link from a contact
router.delete(
  "/:contactId/guardians/:linkId",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateLinkIdParam,
  removeContactGuardianLink
);

// =============================================================================
// Tag Assignment Routes (for specific contact)
// =============================================================================

// Set tags for a contact
router.put(
  "/:contactId/tags",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateContactIdParam,
  validateSetTags,
  setContactTagsHandler
);

// =============================================================================
// Tag Management Routes
// =============================================================================

// Get all tags
router.get(
  "/tags/all",
  authenticateAccount,
  authorizeAccountPermissions("READ_CONTACTS"),
  validateTagListQuery,
  getContactTags
);

// Create predefined tags
router.post(
  "/tags/predefined",
  authenticateAccount,
  authorizeAccountPermissions("MANAGE_CONTACTS"),
  createPredefinedTagsHandler
);

// Create a new tag
router.post(
  "/tags",
  authenticateAccount,
  authorizeAccountPermissions("CREATE_CONTACTS"),
  validateCreateTag,
  createNewTag
);

// Bulk delete tags
router.post(
  "/tags/bulk-delete",
  authenticateAccount,
  authorizeAccountPermissions("DELETE_CONTACTS"),
  customLimiter,
  validateBulkDelete,
  deleteTagsBulk
);

// Get a single tag by ID
router.get(
  "/tags/:id",
  authenticateAccount,
  authorizeAccountPermissions("READ_CONTACTS"),
  validateIdParam,
  getContactTagById
);

// Update an existing tag
router.patch(
  "/tags/:id",
  authenticateAccount,
  authorizeAccountPermissions("UPDATE_CONTACTS"),
  validateIdParam,
  validateUpdateTag,
  updateExistingTag
);

// Delete a single tag
router.delete(
  "/tags/:id",
  authenticateAccount,
  authorizeAccountPermissions("DELETE_CONTACTS"),
  validateIdParam,
  deleteSingleTag
);

export default router;
