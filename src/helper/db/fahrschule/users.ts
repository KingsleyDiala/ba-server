import { PrismaClient } from "@prisma/client";
import { User } from "@prisma/client";

const prisma = new PrismaClient();

// Return all users
async function getAllUsers() {
  try {
    const record = await prisma.user.findMany();
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting records from database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Return single user
async function getUser({ id, email }:{id?: string, email?: string}) {
  try {
    const record = await prisma.user.findMany({
      where: {
        OR: [{ id: id }, {email: email}],
      },
    });
    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while getting record from database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Update user
async function updateUser(data: User) {
  try {
    const record = await prisma.user.update({
      where: { id: data.id },
      data: data,
    });

    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem while updating record in database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Create new user
async function createUser(data: User) {
  try {
    const record = prisma.user.create({
      data: data,
    });

    return record;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem creating new record on database!"
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Delete user
async function deleteUsers(ids: string[]): Promise<boolean> {
  try {
    for (const id of ids) {
      const record = await prisma.user.delete({
        where: { id: id },
      });
    }
    return true;
  } catch (error) {
    throw new Error(
      "Prisma encountered a problem deleting record/s from database"
    );
  } finally {
    await prisma.$disconnect();
  }
};

// Check user exist
async function checkUserExist({ email, id }: {email?: string, id?:string}): Promise<boolean> {
  try {
    const record = await prisma.user.findMany({
      where: {
        OR: [{ email: email }, { id: id }]
      }
    });
    
    return record.length > 0 ? true : false;
  } catch (error) {
    throw new Error('Prisma encountered a problem checking if record exists!')
  } finally {
    await prisma.$disconnect();
  }
};

export {
  getAllUsers,
  getUser,
  createUser,
  updateUser,
  deleteUsers,
  checkUserExist,
};
