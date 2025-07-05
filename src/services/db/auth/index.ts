import { PrismaClient } from "@prisma/client";
import { VerificationToken } from "@prisma/client";
import { InternalServerError } from "../../../../src/middleware/appError.js";

const prisma = new PrismaClient();

async function createTokenRecord(data: any): Promise<VerificationToken> {
  try {
    const record = await prisma.verificationToken.create({
      data,
    });
    return record;
  } catch (error) {
    throw new InternalServerError("Error creating token", error);
  }
}

// Get a single record from reset password token table
async function getTokenRecord(token: string): Promise<VerificationToken> {
  try {
    const record = await prisma.verificationToken.findUnique({
      where: { token: token },
    });
    return record;
  } catch (error) {
    throw new InternalServerError("Error getting record", error);
  }
}

// Update a single record from reset password token table
async function updateTokenRecord(data: any): Promise<VerificationToken> {
  const token = data.token;
  // delete token from data object
  delete data.token;
  try {
    const record = await prisma.verificationToken.update({
      where: { token: token },
      data: data,
    });
    return record;
  } catch (error) {
    throw new InternalServerError("Error updating record", error);
  }
}

export { createTokenRecord, getTokenRecord, updateTokenRecord };
