import asyncHandler from "express-async-handler";
import { getAllTuvs, getTuv as getSingleTuv, createTuv, updateTuv as patchTuv, deleteTuvs, } from "../../services/db/fahrschule/tuvs.js";
// @desc        Get tuvs
// route        GET api/v1/tuvs/
// @access      Private
// @ts-ignore
const getTuvs = asyncHandler(async (req, res, next) => {
    try {
        const record = await getAllTuvs();
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Get tuv
// route        GET api/v1/tuvs/tuv/id
// @access      Private
const getTuv = asyncHandler(async (req, res, next) => {
    try {
        const { id } = req.query;
        const record = await getSingleTuv(id);
        res.status(200).json(record);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Register tuvs
// route        POST api/tuvs
// @access      Public
const registerTuv = asyncHandler(async (req, res, next) => {
    try {
        // Create tuv with data
        const tuv = await createTuv(req.body);
        res.status(201).json(tuv);
    }
    catch (error) {
        next(error);
    }
});
// @desc        UPDATE tuvs profile
// route        PATCH api/tuvs/tuv
// @access      private
const updateTuv = asyncHandler(async (req, res, next) => {
    try {
        const { id, ...rest } = req.body;
        const updatedRecord = await patchTuv(id, rest);
        res.status(200).json(updatedRecord);
    }
    catch (error) {
        next(error);
    }
});
// @desc        Delete tuvs/destroy token. Tuv/s id must be sent in array
// route        DELETE api/tuvs/tuv
// @access      Public
const deleteTuv = asyncHandler(async (req, res, next) => {
    try {
        const idArray = req.body.id;
        // Delete Record
        const deletedRecord = await deleteTuvs(idArray);
        res.status(200).json({
            deleted: deletedRecord,
            message: "Record/s deleted successfully!",
            records: idArray,
        });
    }
    catch (error) {
        next(error);
    }
});
export { registerTuv, updateTuv, deleteTuv, getTuvs, getTuv };
//# sourceMappingURL=tuvController.js.map