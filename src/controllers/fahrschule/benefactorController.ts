import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllBenefactors,
  getBenefactor as getSingleBenefactor,
  createBenefactor,
  updateBenefactor as patchBenefactor,
  deleteBenefactors,
  CreateUpdateRequestBody,
} from "@/services/db/fahrschule/benefactors.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get benefactors
// route        GET api/v1/benefactors/
// @access      Private
// @ts-ignore
const getBenefactors: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllBenefactors();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get benefactor
// route        GET api/v1/benefactors/benefactor/id
// @access      Private
const getBenefactor: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.params;
    const record = await getSingleBenefactor({ id: id });
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register benefactors
// route        POST api/benefactors
// @access      Public
const registerBenefactor: RequestHandler<{}, {}, CreateUpdateRequestBody> = asyncHandler(
  async (req, res, next) => {
    try {
      // Create benefactor with data
      const benefactor = await createBenefactor(req.body);

      res.status(201).json(benefactor);
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE benefactors profile
// route        PATCH api/benefactors/benefactor
// @access      private
const updateBenefactor: RequestHandler<
  { id: string },
  {},
  CreateUpdateRequestBody & { students?: string[] }
> = asyncHandler(async (req, res, next) => {
  try {
    const data = req.body;
    const { id } = req.params;

    // Patch benefactor with new data
    const updatedRecord = await patchBenefactor(id, data);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete benefactors/destroy token. Benefactor/s id must be sent in array
// route        DELETE api/benefactors/benefactor
// @access      Public
const deleteBenefactor: RequestHandler<{}, {}, { ids?: string[] }> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);

      const idArray = req.body.ids;

      // Delete Record
      const deletedRecord = await deleteBenefactors(idArray, language);

      res.status(200).json({
        deleted: deletedRecord,
        message: rm.general.recordsDeleted(),
        records: idArray,
      });
    } catch (error) {
      next(error);
    }
  }
);

export { registerBenefactor, updateBenefactor, deleteBenefactor, getBenefactors, getBenefactor };
