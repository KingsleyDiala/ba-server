import { PrismaClient } from "@prisma/client";
import faker from "faker";

const prisma = new PrismaClient();

async function getAllStudents() {
  try {
    return await prisma.student.findMany();
  } catch (error) {
    console.log(error);
  } finally {
    await prisma.$disconnect();
  }
};

async function main() {
  for (let i = 0; i < 30; i++) {
    await prisma.order.create({
      data: {
        id: faker.datatype.uuid().substr(0, 10),
        order_number: 'BA'.concat(faker.datatype.number({ min: 10000000, max: 99999999 }).toString()),
        total_price: faker.commerce.price(),
        order_date: faker.date.recent(),
        shipping_info: faker.address.streetAddress(),
        payment_info: faker.finance.creditCardNumber(),
        status: faker.datatype.boolean(),
        student_id: faker.random.arrayElement(await getAllStudents()).id,
      },
    });
  }
};

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
