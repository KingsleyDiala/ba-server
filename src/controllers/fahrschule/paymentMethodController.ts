import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllPaymentMethods,
  getPaymentMethod as getSinglePaymentMethod,
  createPaymentMethod,
  updatePaymentMethod as patchPaymentMethod,
  deletePaymentMethods,
} from "@/services/db/fahrschule/paymentMethods.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get payment methods
// route        GET api/v1/payment methods/
// @access      Private
// @ts-ignore
const getPaymentMethods: RequestHandler = asyncHandler(async (_, res, next) => {
  try {
    const record = await getAllPaymentMethods();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get paymentMethod
// route        GET api/v1/payment methods/paymentMethod/id
// @access      Private
const getPaymentMethod: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.query;

    const record = await getSinglePaymentMethod(id);
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register payment methods
// route        POST api/payment methods
// @access      Public
const registerPaymentMethod: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    // Create paymentMethod with data
    const paymentMethod = await createPaymentMethod(req.body);

    res.status(201).json(paymentMethod);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE payment methods profile
// route        PATCH api/payment-methods/payment-method
// @access      private
const updatePaymentMethod: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;

    // Patch paymentMethod with new data
    const updatedRecord = await patchPaymentMethod(id, req.body);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete payment methods/destroy token. PaymentMethod/s id must be sent in array
// route        DELETE api/payment methods/paymentMethod
// @access      Public
const deletePaymentMethod: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idArray = req.body.id;

    // Delete Record
    const deletedRecord = await deletePaymentMethods(idArray);

    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.recordsDeleted(),
      records: idArray,
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  getPaymentMethods,
  getPaymentMethod,
};
