import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllBranches,
  getBranch as getSingleBranch,
  createBranch,
  updateBranch as patchBranch,
  deleteBranch as deleteBranchService,
  checkBranchDependencies,
  CreateBranchType,
} from "@/services/db/fahrschule/branches.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { geocodeAddress } from "@/utils/geocode.js";

// @desc        Get branches
// route        GET api/v1/branches/
// @access      Private
// @ts-ignore
const getBranches: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllBranches();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get branch
// route        GET api/v1/branches/branch/id
// @access      Private
const getBranch: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.query;

    const record = await getSingleBranch(id);

    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register branches
// route        POST api/branches
// @access      Public
const registerBranch: RequestHandler<{}, {}, CreateBranchType> = asyncHandler(
  async (req, res, next) => {
    try {
      const data: CreateBranchType = { ...req.body };

      // Auto-geocode if no coordinates provided
      if (!data.latitude && !data.longitude && data.address && data.city) {
        const coords = await geocodeAddress(
          data.address,
          data.postcode || "",
          data.city,
          data.country || "Germany"
        );
        if (coords) {
          data.latitude = coords.latitude;
          data.longitude = coords.longitude;
        }
      }

      const branch = await createBranch(data);
      res.status(201).json(branch);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE branches profile
// route        PATCH api/branches/branchId
// @access      private
const updateBranch: RequestHandler<{ id: string }, {}, Partial<CreateBranchType>> = asyncHandler(
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const data: Partial<CreateBranchType> = { ...req.body };

      // Auto-geocode if address fields changed but no coordinates provided
      const addressChanged = data.address || data.city || data.postcode;
      const hasExplicitCoords = data.latitude !== undefined || data.longitude !== undefined;

      if (addressChanged && !hasExplicitCoords) {
        // Fetch current branch to get full address
        const current = await getSingleBranch(id);
        const address = data.address || current?.address || "";
        const postcode = data.postcode || current?.postcode || "";
        const city = data.city || current?.city || "";
        const country = data.country || current?.country || "Germany";

        const coords = await geocodeAddress(address, postcode, city, country);
        if (coords) {
          data.latitude = coords.latitude;
          data.longitude = coords.longitude;
        }
      }

      const updatedRecord = await patchBranch(id, data);
      res.status(200).json(updatedRecord);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Delete a single branch (soft delete)
// route        DELETE api/branches/:id
// @access      Private
const deleteBranch: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { id } = req.params;

    await deleteBranchService(id);

    res.status(200).json({
      message: rm.general.dataDeleted(),
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Check branch dependencies before delete
// route        GET api/v1/branches/:id/dependencies
// @access      Private
const getBranchDependencies: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    const dependencies = await checkBranchDependencies(id);
    res.status(200).json({ data: dependencies });
  } catch (error) {
    next(error);
  }
});

export {
  registerBranch,
  updateBranch,
  deleteBranch,
  getBranches,
  getBranch,
  getBranchDependencies,
};
