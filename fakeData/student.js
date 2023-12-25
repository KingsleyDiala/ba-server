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

function generateRandomId(num) {
  let number = 4281622546;
  // Add 1 to number
  number = (number + num).toString();
  return number;
}

async function getAllInstructors() {
  try {
    return await prisma.instructor.findMany();
  } catch (error) {
    console.log(error)
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  for (let i = 0; i < 50; i++) {
    await prisma.student.create({
      data: {
        id: faker.datatype.number({ min: 1000000000, max: 9999999999 }).toString(),
        first_name: faker.name.firstName(),
        last_name: faker.name.lastName(),
        middle_name: faker.name.middleName(),
        gender: faker.random.arrayElement(["Männlich", "Weiblich"]),
        birthday: faker.date.past().toISOString().split("T")[0],
        email: faker.internet.email(),
        telephone: faker.phone.phoneNumber(),
        address: faker.address.streetAddress(),
        city: faker.address.city(),
        postcode: faker.address.zipCode(),
        registered_at: faker.date.recent(),
        location: faker.address.country(),
        class: getRandomClass(),
        salutation: faker.name.prefix(),
        issue_type: faker.random.word(),
        course: faker.random.word(),
        price_list: faker.commerce.price(),
        language: faker.random.arrayElement([
          "English",
          "Spanish",
          "French",
          "German",
          "Chinese",
        ]),
        citizenship: faker.address.country(),
        info: faker.lorem.sentence(),
        visual_aid: faker.datatype.boolean(),
        instructor_id: faker.random.arrayElement(await getAllInstructors()).id,
      },
    });
  }
}

main()
  .catch((e) => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });


