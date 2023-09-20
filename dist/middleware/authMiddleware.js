import jwt from "jsonwebtoken";
import expressAsyncHandler from "express-async-handler";
import { getRecord } from "../helper/api/db.js";
;
const protect = expressAsyncHandler(async (req, res, next) => {
    let token;
    token = req.cookies.jwt;
    if (token) {
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            req.user = await getRecord({ argument: decoded.userId, table_name: 'users', column_name: 'id' });
            next();
        }
        catch (error) {
            res.status(401);
            throw new Error('Not authorized. Invalid Token.');
        }
    }
    else {
        res.status(401);
        throw new Error(" Not authorized. No Token.");
    }
});
export { protect };
//# sourceMappingURL=authMiddleware.js.map