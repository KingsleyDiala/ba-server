import prisma from "../../../prismaClient.js";
// Return all users
async function getAllUsers() {
    const record = await prisma.user.findMany();
    return record;
}
// Return single user
async function getUser({ id, email }) {
    const record = await prisma.user.findMany({
        where: {
            OR: [{ id: id }, { email: email }],
        },
    });
    return record;
}
// Update user
async function updateUser(data) {
    const record = await prisma.user.update({
        where: { id: data.id },
        data: data,
    });
    return record;
}
// Create new user
async function createUser(data) {
    const record = prisma.user.create({
        data: data,
    });
    return record;
}
// Delete user
async function deleteUsers(ids) {
    for (const id of ids) {
        await prisma.user.delete({
            where: { id: id },
        });
    }
    return true;
}
// Check user exist
async function checkUserExist({ email, id, }) {
    const record = await prisma.user.findMany({
        where: {
            OR: [{ email: email }, { id: id }],
        },
    });
    return record.length > 0 ? true : false;
}
export { getAllUsers, getUser, createUser, updateUser, deleteUsers, checkUserExist, };
//# sourceMappingURL=users.js.map