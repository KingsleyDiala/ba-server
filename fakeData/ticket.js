import { PrismaClient } from "@prisma/client";
import faker from "faker";

const prisma = new PrismaClient();

function getRandomClass() {
  let result = [];
  const classes = ["A", "B", "C", "D"];
  // push random class to result
  result.push(classes[Math.floor(Math.random() * classes.length)]);
  return result;
}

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

async function main() {
  for (let i = 0; i < 100; i++) {
    await prisma.ticket.create({
      data: {
        id: faker.datatype.number({ min: 1000000000, max: 9999999999 }).toString(),
        student_id: faker.random.arrayElement(await getAllStudents()).id,
        units: faker.datatype.number({ min: 1, max: 4 }),
        price: faker.commerce.price(),
        drive_type: faker.random.arrayElement(['Sonderfahrt', 'Normalerfahrt', 'Nachtfahrt', 'Autobahnfahrt']),
        comment: faker.lorem.sentence(),
        payment_method: faker.random.arrayElement(['Kredit Karte', 'Debit Karte', 'Kasse', 'Bank']),
        paid: faker.datatype.boolean(),
        order_id: faker.random.arrayElement(await getAllOrders()).id,
        valid: faker.datatype.boolean(),
      },
    });
  }
}

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
