import expressAsyncHandler from "express-async-handler";
const updateUserPermission = expressAsyncHandler((req, res, next) => {
    const { password, ...rest } = req.user;
    if (req.user.role > 1) {
        req.user = { ...rest };
    }
});
export { updateUserPermission };
//# sourceMappingURL=userMiddleware.js.map