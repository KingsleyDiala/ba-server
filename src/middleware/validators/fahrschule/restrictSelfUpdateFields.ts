import { NextFunction, Request, Response } from "express";

/**
 * Fields that students are allowed to update on their own profile.
 * All other fields will be stripped when a student updates their own record.
 * Admins with UPDATE_STUDENTS permission bypass this restriction.
 */
const STUDENT_SELF_UPDATE_ALLOWED_FIELDS = [
  "first_name",
  "last_name",
  "middle_name",
  "telephone",
  "address",
  "city",
  "postcode",
  "country",
  "language",
  "citizenship",
  "visual_aid",
  "place_of_birth",
  "salutation",
  "gender",
  "title",
  "extra_personal_info",
];

/**
 * Middleware that restricts which fields a student can update when editing their own profile.
 * If the user is the entity owner (student updating their own profile), only safe fields are allowed.
 * Admins (non-entity-owners) can update all fields.
 *
 * @param resourceIdParam - The route param name containing the resource ID (e.g., "id")
 */
export const restrictSelfUpdateFields = (resourceIdParam: string) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const userEntityId = (req.user as { entity_id?: string } | undefined)?.entity_id;
    const resourceId = req.params[resourceIdParam];

    // If this is a self-update (entity owner), restrict to safe fields
    if (resourceId && userEntityId && resourceId === userEntityId) {
      const bodyFields = Object.keys(req.body);
      for (const field of bodyFields) {
        if (!STUDENT_SELF_UPDATE_ALLOWED_FIELDS.includes(field)) {
          delete req.body[field];
        }
      }
    }

    // Files (new_image) are always allowed for self-updates — they go through req.files, not req.body
    next();
  };
};
