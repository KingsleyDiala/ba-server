import prisma from "../../../prismaClient.js";
import { BadRequestError } from "../../../../src/middleware/appError.js";
// Return all users
async function getAllUsersService() {
    return prisma.user.findMany({
        where: { deleted_at: null },
        include: { roles: true },
    });
}
// Return single user
async function getUserService({ id, email, }) {
    if (!id && !email) {
        throw new BadRequestError("ID or email is required");
    }
    return prisma.user.findFirst({
        where: {
            OR: [{ id }, { email }],
            deleted_at: null,
        },
        include: { roles: true, image: true },
    });
}
// Update user
async function updateUserService(id, data) {
    if (!id) {
        throw new BadRequestError("User ID is required");
    }
    return prisma.user.update({
        where: { id },
        data: {
            ...data,
        },
        include: { roles: true, image: true },
    });
}
// Create new user
async function createUserService(data) {
    return prisma.user.create({
        data: {
            ...data,
            created_at: new Date(),
        },
        include: { roles: true, image: true },
    });
}
// Delete user (soft delete)
async function deleteUsersService(ids) {
    await prisma.user.updateMany({
        where: { id: { in: ids }, deleted_at: null },
        data: { deleted_at: new Date() },
    });
    return true;
}
// Check user exists
async function checkUserExist({ email, id, }) {
    if (!id && !email) {
        return false;
    }
    const record = await prisma.user.findFirst({
        where: {
            OR: [{ email }, { id }],
            deleted_at: null,
        },
    });
    return !!record;
}
export { getAllUsersService, getUserService, createUserService, updateUserService, deleteUsersService, checkUserExist, };
//# sourceMappingURL=userService.js.map