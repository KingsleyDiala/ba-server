import { PrismaClient } from "@prisma/client";
import faker from "faker";

const prisma = new PrismaClient();

async function main() {
  // Create 10 roles and permissions
  for (let i = 0; i < 10; i++) {
    const role = await prisma.role.create({
      data: {
        id: faker.datatype.number({ min: 1000000, max: 9999999 }).toString(),
        name: faker.random.arrayElement([
          "Finance",
          "Marketing",
          "Human Resources",
          "Information Technology",
          "Operations",
          "Research and Development",
          "Customer Service",
          "Sales",
          "Legal",
          "Administration",
        ]) + i,
      },
    });

    const permission = await prisma.permission.create({
      data: {
        id: faker.datatype.number({ min: 1000000, max: 9999999 }).toString(),
        name: faker.random.arrayElement(['Read', 'Write', 'Update', 'Delete']) + i,
      },
    });

    // Create UserRole and RolePermission for each user and role
    for (let j = 0; j < 5; j++) {
      await prisma.userRole.create({
        data: {
          id: faker.datatype.uuid().substr(0, 10),
          user_id: "8660863940",
          role_id: role.id,
        },
      });

      await prisma.rolePermission.create({
        data: {
          id: faker.datatype.uuid().substr(0, 10),
          role_id: role.id,
          permission_id: permission.id,
        },
      });
    }
  }
}

main()
  .catch((e) => {
    throw e;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });