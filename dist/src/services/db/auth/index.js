import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function createTokenRecord(data) {
    try {
        const record = await prisma.passwordResetToken.create({
            data,
        });
        return record;
    }
    catch (error) {
        console.error('Error creating record:', error);
        throw error;
    }
}
;
// Get a single record from reset password token table
async function getTokenRecord(token) {
    try {
        const record = await prisma.passwordResetToken.findUnique({
            where: { token: token },
        });
        return record;
    }
    catch (error) {
        throw new Error('Error getting record: ' + error);
    }
}
// Update a single record from reset password token table
async function updateTokenRecord(data) {
    const token = data.token;
    // delete token from data object
    delete data.token;
    try {
        const record = await prisma.passwordResetToken.update({
            where: { token: token },
            data: data,
        });
        return record;
    }
    catch (error) {
        throw new Error('Error updating record: ' + error);
    }
}
export { createTokenRecord, getTokenRecord, updateTokenRecord };
//# sourceMappingURL=index.js.map