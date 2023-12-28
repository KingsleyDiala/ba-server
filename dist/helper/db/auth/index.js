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
export { createTokenRecord };
//# sourceMappingURL=index.js.map