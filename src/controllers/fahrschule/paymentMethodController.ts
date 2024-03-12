import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllPaymentMethods,
  getPaymentMethod as getSinglePaymentMethod,
  createPaymentMethod,
  updatePaymentMethod as patchPaymentMethod,
  deletePaymentMethods,
  checkPaymentMethodExist,
} from "../../helper/db/fahrschule/paymentMethods.js";
import { generateUniqueNumericalID } from "../../helper/db/auxFunctions.js";
import { convertKeysToCamelCase } from "../../utils/convertKeysToCamelCase.js";

// Types
import { StudentPaymentMethod } from "@prisma/client";

// @desc        Get payment methods
// route        GET api/v1/payment methods/
// @access      Private
// @ts-ignore
const getPaymentMethods: RequestHandler = asyncHandler(async (req, res) => {
  const record = await getAllPaymentMethods();
  res.status(200).json(convertKeysToCamelCase(record));
});

// @desc        Get paymentMethod
// route        GET api/v1/payment methods/paymentMethod/id
// @access      Private
const getPaymentMethod: RequestHandler = asyncHandler(async (req, res) => {
  const { id }: { id?: string; } = req.query;

  const user = await checkPaymentMethodExist({ id: id });
  
  if (user) {
    const record = await getSinglePaymentMethod({ id: id});
    res.status(200).json(convertKeysToCamelCase(record));
  } else {
    res.status(200).json({ message: "Record not found!" });
  }
});

// @desc        Register payment methods
// route        POST api/payment methods
// @access      Public
const registerPaymentMethod: RequestHandler = asyncHandler(async (req, res) => {
  // generate new id
  let paymentMethodID: string;
  let paymentMethodIdExists: boolean = true;

  // Generate new id if id already assigned to a user.
  while (paymentMethodIdExists) {
    paymentMethodID = generateUniqueNumericalID(30);
    paymentMethodIdExists = await checkPaymentMethodExist({ id: paymentMethodID });
  }

  const data: StudentPaymentMethod = {
    ...req.body,
    id: paymentMethodID,
    is_active: JSON.parse(req.body.is_active),
  };

  // Create paymentMethod with data
  const paymentMethod = await createPaymentMethod(data);

  res.status(201).json(convertKeysToCamelCase(paymentMethod));
});

// @desc        UPDATE payment methods profile
// route        PATCH api/payment-methods/payment-method
// @access      private
const updatePaymentMethod: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = req.body;

  const recordExist = await checkPaymentMethodExist({ id: id });

  // Trow error if paymentMethod doesn't exist
  if (!recordExist) {
    res.status(404);
    throw new Error(`Record not found! Cannot update record with id ${id}.`);
  }

  const data = { ...req.body};
  // Patch paymentMethod with new data
  const updatedRecord = await patchPaymentMethod({ data: data, id: id });

  res.status(200).json(convertKeysToCamelCase(updatedRecord));
});

// @desc        Delete payment methods/destroy token. PaymentMethod/s id must be sent in array
// route        DELETE api/payment methods/paymentMethod
// @access      Public
const deletePaymentMethod: RequestHandler = asyncHandler(async (req, res) => {
  const idArray = req.body.id;

  // Check if 'ids' is provided and is an array
  if (!idArray || !Array.isArray(idArray) || idArray.length === 0) {
    res.status(400);
    throw new Error("Invalid or missing paymentMethod IDs.");
  }

  for (const id of idArray) {
    const recordExist = await checkPaymentMethodExist({ id: id });

    // Return error if id doesn't exist
    if (!recordExist) {
      res.status(404);
      throw new Error(`Record not found! Cannot delete record with ID ${id}.`);
    }
  }
  // Delete Record
  const deletedRecord = await deletePaymentMethods(idArray);

  res.status(200).json({
    deleted: deletedRecord,
    message: "Record/s deleted successfully!",
    records: idArray,
  });
});

export { registerPaymentMethod, updatePaymentMethod, deletePaymentMethod, getPaymentMethods, getPaymentMethod };
