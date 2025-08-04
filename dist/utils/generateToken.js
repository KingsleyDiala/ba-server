import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
const generateToken = (res, userId) => {
    try {
        const token = jwt.sign({ userId }, env.JWT_SECRET, {
            expiresIn: "1d",
        });
        res.cookie("jwt", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV !== "development",
            sameSite: "strict",
            maxAge: 1 * 24 * 60 * 60 * 1000,
        });
        return token;
    }
    catch (error) {
        throw new Error(error.message);
    }
};
export default generateToken;
//# sourceMappingURL=generateToken.js.map