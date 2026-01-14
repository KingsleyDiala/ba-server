import { VehicleStatus } from "@prisma/client";
import prisma from "../../src/prismaClient.js";

async function seedBranches() {
  const branches = [
    {
      name: "Artern Niederlassung",
      address: "Kachstedter Straße 4",
      city: "Artern",
      postcode: "406556", // Note: This seems unusually long; typical German postcode is 5 digits (e.g., "06556")
      country: "Deutschland",
      is_active: true,
      email: "artern@ba-fahrschule.de",
      phone: "+49 3466 123456",
      owner_name: "BA Fahrschule",
    },
    {
      name: "Bad Frankenhausen Niederlassung",
      address: "Klosterstraße 14",
      city: "Bad Frankenhausen",
      postcode: "06567",
      country: "Deutschland",
      is_active: true,
      email: "bad-frankenhausen@ba-fahrschule.de",
      phone: "+49 34671 987654",
      owner_name: "BA Fahrschule",
    },
    {
      name: "Erfurt Niederlassung",
      address: "Stotternheimer Str. 70",
      city: "Erfurt",
      postcode: "99098",
      country: "Deutschland",
      is_active: true,
      email: "erfurt@ba-fahrschule.de",
      phone: "+49 361 555123",
      owner_name: "BA Fahrschule",
    },
    {
      name: "Schlossvipach Niederlassung",
      address: "Lange Str. 20",
      city: "Schloßvippach",
      postcode: "99195",
      country: "Deutschland",
      is_active: true,
      email: "schlossvippach@ba-fahrschule.de",
      phone: "+49 36202 789012",
      owner_name: "BA Fahrschule",
    },
    {
      name: "Sömmerda",
      address: "Weissenseerstraße 52",
      city: "Großbrembach",
      postcode: "99610",
      country: "Deutschland",
      is_active: true,
      email: "soemmerda@ba-fahrschule.de",
      phone: "+49 3634 345678",
      owner_name: "BA Fahrschule",
    },
  ];

  for (const branch of branches) {
    const result = await prisma.branch.upsert({
      where: { name: branch.name }, // Use `name` as the unique identifier
      update: {
        address: branch.address,
        city: branch.city,
        postcode: branch.postcode,
        country: branch.country,
        is_active: branch.is_active,
        email: branch.email,
        phone: branch.phone,
        owner_name: branch.owner_name,
      },
      create: {
        name: branch.name,
        address: branch.address,
        city: branch.city,
        postcode: branch.postcode,
        country: branch.country,
        is_active: branch.is_active,
        email: branch.email,
        phone: branch.phone,
        owner_name: branch.owner_name,
      },
    });

    // Check if this was an insert or update
    const existingBranch = await prisma.branch.findUnique({ where: { name: branch.name } });
    if (existingBranch && existingBranch.created_at < new Date(Date.now() - 1000)) {
      console.log(`⏭️  Branch already exists: ${branch.name}`);
    } else {
      console.log(`✅ Created branch: ${branch.name}`);
    }
  }

  console.log("Branches seeded.");
}

async function seedVehicles() {
  const vehiclesData = [
    {
      id: "88442",
      name: "Anhänger",
      license_plate: "BF II 4711",
      chassis_no: "",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "86218",
      name: "Anhänger BE",
      license_plate: "EF BA 45",
      chassis_no: "",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "46460",
      name: "Ford Focus (blau grau) 676",
      license_plate: "EF BA 676",
      chassis_no: "",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "76780",
      name: "Ford Focus (blau-grau) 382",
      license_plate: " EF BA 382",
      chassis_no: "07",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "35923",
      name: "Ford Focus (hellblau)",
      license_plate: "EF BA 646",
      chassis_no: "",
      transmission: "Automatik",
      status: VehicleStatus.IN_MAINTENANCE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "21544",
      name: "Ford Focus 1",
      license_plate: "EF BA 636",
      chassis_no: "",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "70070",
      name: "Ford Focus 626",
      license_plate: "EF BA 626",
      chassis_no: "",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "03480",
      name: "Ford Focus Schalter 161",
      license_plate: "EF BA 161",
      chassis_no: "15",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "87126",
      name: "Ford Focus Weiß",
      license_plate: " EF BA 616",
      chassis_no: "13",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "79219",
      name: "Ford Kuga",
      license_plate: " EF BA 185",
      chassis_no: "03",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "42767",
      name: "Ford Kuga Hybrid",
      license_plate: "EF BA 242",
      chassis_no: "",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "43189",
      name: "Honda",
      license_plate: " EF CU 47",
      chassis_no: "",
      transmission: "Schaltung",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "54963",
      name: "Honda A1",
      license_plate: "EF CU 47",
      chassis_no: "",
      transmission: "Schaltung",
      status: VehicleStatus.IN_MAINTENANCE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
    {
      id: "19668",
      name: "IVECO, 1A3C",
      license_plate: "EF BA 923",
      chassis_no: "16",
      transmission: "Automatik",
      status: VehicleStatus.ACTIVE,
      created_at: new Date(),
      deleted_at: null,
      archived_at: null,
      classes: [],
    },
  ];

  // Upsert vehicles and their relationships
  for (const vehicle of vehiclesData) {
    try {
      // Check if vehicle already exists by license plate or name
      const existingVehicle = await prisma.vehicle.findFirst({
        where: {
          OR: [
            { id: vehicle.id },
            { license_plate: vehicle.license_plate },
            { name: vehicle.name },
          ],
        },
      });

      if (existingVehicle) {
        console.log(`⏭️  Vehicle already exists: ${vehicle.name} (${vehicle.license_plate})`);
        continue;
      }

      // Create new vehicle if it doesn't exist
      await prisma.vehicle.create({
        data: {
          id: vehicle.id,
          name: vehicle.name,
          license_plate: vehicle.license_plate,
          chassis_no: vehicle.chassis_no,
          transmission: vehicle.transmission,
          status: vehicle.status,
          created_at: vehicle.created_at,
          deleted_at: vehicle.deleted_at,
          archived_at: vehicle.archived_at,
        },
      });
      console.log(`✅ Created vehicle: ${vehicle.name} (${vehicle.license_plate})`);
    } catch (error: any) {
      console.error(`❌ Error seeding vehicle ${vehicle.name}:`, error?.message);
    }
  }
  console.log("Vehicles seeded successfully!");
}

/**
 * Main function to run branch and vehicle seeds
 */
export async function seedBranchesAndVehicles() {
  try {
    console.log("🌱 Seeding branches and vehicles...");

    await seedBranches();
    await seedVehicles();

    const totalBranches = await prisma.branch.count({ where: { is_active: true } });
    const totalVehicles = await prisma.vehicle.count();

    console.log("🎉 Branches and vehicles seeding completed!");
    console.log(`📊 Summary:`);
    console.log(`   - Active branches: ${totalBranches}`);
    console.log(`   - Total vehicles: ${totalVehicles}`);
  } catch (error) {
    console.error("❌ Error seeding branches and vehicles:", error);
    throw error;
  }
}
