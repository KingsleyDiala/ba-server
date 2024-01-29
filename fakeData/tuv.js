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
}

async function getAllOrders() {
  try {
    return await prisma.order.findMany();
  } catch (error) {
    console.log(error);
  } finally {
    await prisma.$disconnect();
  }
}

const tuvData = [
  {
    name: "Niederlassung Erfurt DEKRA Automobil GmbH",
    street: '',
    city: '',
    postcode: '',
    description: '',
  },
];

async function main() {
  for (let i = 0; i < 30; i++) {
    await prisma.tuv.create({
      data: {
        id: faker.datatype.uuid().substr(0, 20),
        invoice_number: "BA".concat(
          faker.datatype.number({ min: 10000000, max: 99999999 }).toString()
        ),
        issue_date: faker.date.past(),
        due_date: faker.date.future(),
        status: faker.random.arrayElement([
          "DRAFT",
          "SENT",
          "PAID",
          "OVERDUE",
          "VOID",
        ]),
        student_id: faker.random.arrayElement(await getAllStudents()).id,
        orders: {
          connect: faker.random.arrayElement(await getAllOrders()),
        },
      },
    });
  }
}

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
