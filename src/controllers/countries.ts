import { RequestHandler } from "express";
import expressAsyncHandler from "express-async-handler";
import { getAllCountriesService } from "../services/db/countries.js";

// @desc        Get all countries
// route        GET api/v1/countries
// @access      Private
export const getAllCountriesController: RequestHandler = expressAsyncHandler(
  async (_, res, next) => {
    try {
      const record = await getAllCountriesService();
      res.status(200).json(record);
    } catch (error) {
      next(error);
    }
  }
);
