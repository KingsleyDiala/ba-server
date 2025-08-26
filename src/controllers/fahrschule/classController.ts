import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllClasses,
  getClass as getSingleClass,
  createClass,
  updateClass as patchClass,
  deleteClasses,
} from "@/services/db/fahrschule/classes.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc        Get classes
// route        GET api/v1/classes/
// @access      Private
// @ts-ignore
const getClasses: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const record = await getAllClasses();
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Get class
// route        GET api/v1/classes/class/id
// @access      Private
const getClass: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id }: { id?: string } = req.query;

    const record = await getSingleClass(id);
    res.status(200).json(record);
  } catch (error) {
    next(error);
  }
});

// @desc        Register classes
// route        POST api/classes
// @access      Public
const registerClass: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const data = req.body;

    // Create class with data
    const newClass = await createClass(data);

    res.status(201).json(newClass);
  } catch (error) {
    next(error);
  }
});

// @desc        UPDATE classes profile
// route        PATCH api/classes/class
// @access      private
const updateClass: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    // Patch class with new data
    const updatedRecord = await patchClass(id, req.body);

    res.status(200).json(updatedRecord);
  } catch (error) {
    next(error);
  }
});

// @desc        Delete classes/destroy token. Class/s id must be sent in array
// route        DELETE api/classes/class
// @access      Public
const deleteClass: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idArray = req.body.ids;

    // Delete Record
    const deletedRecord = await deleteClasses(idArray);

    res.status(200).json({
      deleted: deletedRecord,
      message: rm.general.recordsDeleted(),
      records: idArray,
    });
  } catch (error) {
    next(error);
  }
});

export { registerClass, updateClass, deleteClass, getClasses, getClass };
