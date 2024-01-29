import { PrismaClient } from "@prisma/client";
import faker from 'faker'

const prisma = new PrismaClient();

function getRandomClass() {
  let result = []
  const classes = ['A', 'B', 'C', 'D']
  // push random class to result
  result.push(classes[Math.floor(Math.random() * classes.length)])
  return result;
}

function generateRandomId(num) {
  let number = 2384221635;
  // Add 1 to number
  number = (number + num).toString();
  return number;
}

// Get random gender
function getGender() {
  const genders = ["Männlich", "Weiblich"];
  return genders[Math.floor(Math.random() * genders.length)];
}

async function main() {
  for (let i = 0; i < 10; i++) {
    await prisma.instructor.create({
      data: {
        id: faker.datatype.number({ min: 1000000000, max: 9999999999 }).toString(),
        first_name: faker.name.firstName(),
        last_name: faker.name.lastName(),
        middle_name: faker.name.middleName(),
        email: faker.internet.email(),
        password: faker.internet.password(),
        telephone: faker.phone.phoneNumber(),
        address: faker.address.streetAddress(),
        city: faker.address.city(),
        postcode: faker.address.zipCode(),
        active_since: faker.date.past(),
        active_till: faker.date.future(),
        also_active_at: faker.company.companyName(),
        training_class: getRandomClass(),
        gender: getGender(),
        birthday: `${faker.date.past().toISOString().split("T")[0]}`,
      },
    });
  }
} 


main()
  .catch(e => console.error(e))
  .finally(async () => {
    await prisma.$disconnect()
  });


