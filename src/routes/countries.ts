import express from "express";
import { getAllCountriesController } from "@/controllers/countries.js";
import { authenticateAccount } from "@/middleware/account-auth-middleware.js";

const countriesRoute = express.Router();

countriesRoute.get("/", authenticateAccount, getAllCountriesController);

export default countriesRoute;
