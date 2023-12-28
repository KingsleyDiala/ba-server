import { PrismaClient } from '@prisma/client';
import { PasswordResetToken } from '@prisma/client';

const prisma = new PrismaClient();

async function createTokenRecord(data: any): Promise<PasswordResetToken> {
  try {
    const record = await prisma.passwordResetToken.create({
      data,
    });
    return record;
  } catch (error) {
    console.error('Error creating record:', error);
    throw error;
  }
};

export { createTokenRecord };