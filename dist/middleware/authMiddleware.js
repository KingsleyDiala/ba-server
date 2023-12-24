import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { getUser } from "../helper/db/auth/users.js";
const protect = expressAsyncHandler(async (req, res, next) => {
    let token;
    token = req.cookies.jwt;
    const now = Date.now();
    if (token) {
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            if (decoded.exp > now) {
                res.status(401).json({ message: "Not authorized. Invalid Token." });
                throw new Error(" Oops! token expired! Sign in again to get fresh token.");
            }
            const user = await getUser({ id: decoded.userId });
            req.user = user[0];
            next();
        }
        catch (error) {
            res.status(401).json({ message: "Not authorized. Invalid Token." });
            throw new Error("Not authorized. Invalid Token.");
        }
    }
    else {
        res.status(401).json({ message: "Not authorized. No Token." });
        throw new Error(" Not authorized. No Token.");
    }
});
export { protect };
//# sourceMappingURL=authMiddleware.js.map