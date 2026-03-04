/**
 * E2E Test: Vehicle Management
 *
 * Comprehensive tests for vehicle management functionality in a German driving school context.
 * Vehicles are critical resources for driving lessons - they must be properly managed,
 * assigned to instructors, and their availability tracked.
 *
 * Test scenarios:
 * 1. Vehicle CRUD operations (create, read, update, soft delete)
 * 2. Vehicle status management (ACTIVE, IN_MAINTENANCE, ARCHIVED)
 * 3. Instructor-Vehicle assignments
 * 4. Vehicle availability checking
 * 5. Error handling and validation
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import { createServer } from "../../src/utils/server.js";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import { VehicleStatus } from "@prisma/client";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Vehicle Management (Real Database)", () => {
  let app: Express;
  const testPassword = "Test@Password123";
  let hashedPassword: string;

  // Test fixtures
  interface TestAccount {
    id: string;
    email: string;
    accessToken: string;
    refreshToken?: string;
  }

  let adminAccount: TestAccount;
  let regularAccount: TestAccount;
  let testBranch: { id: string; name: string };
  let testClass: { id: string; name: string };
  let testInstructor: { id: string; first_name: string; last_name: string };
  let testInstructor2: { id: string; first_name: string; last_name: string };

  /**
   * Generate unique vehicle data for testing
   */
  const generateVehicleData = (overrides: Partial<{
    name: string;
    license_plate: string;
    transmission: string;
    chassis_no: string;
    brand: string;
    model: string;
    status: VehicleStatus;
    year: string;
    color: string;
    fuel_type: string;
  }> = {}) => ({
    name: overrides.name || `Test Vehicle ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    license_plate: overrides.license_plate || `B-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
    transmission: overrides.transmission || "MANUAL",
    chassis_no: overrides.chassis_no || `WVWZZZ${Math.random().toString(36).slice(2, 11).toUpperCase()}`,
    brand: overrides.brand || "Volkswagen",
    model: overrides.model || "Golf",
    status: overrides.status || VehicleStatus.ACTIVE,
    year: overrides.year || "2023",
    color: overrides.color || "Silver",
    fuel_type: overrides.fuel_type || "Diesel",
  });

  /**
   * Create a vehicle directly in the database for testing
   */
  const createVehicleInDb = async (data: Partial<{
    name: string;
    license_plate: string;
    transmission: string;
    chassis_no: string;
    brand: string;
    model: string;
    status: VehicleStatus;
    year: string;
    color: string;
    fuel_type: string;
    deleted_at: Date | null;
    driving_instructors: string[];
  }> = {}) => {
    const vehicleData = generateVehicleData(data);
    const vehicleId = `V${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const vehicle = await testPrisma.vehicle.create({
      data: {
        id: vehicleId,
        name: vehicleData.name,
        license_plate: vehicleData.license_plate,
        transmission: vehicleData.transmission,
        chassis_no: vehicleData.chassis_no,
        brand: vehicleData.brand,
        model: vehicleData.model,
        status: data.status || VehicleStatus.ACTIVE,
        year: vehicleData.year,
        color: vehicleData.color,
        fuel_type: vehicleData.fuel_type,
        deleted_at: data.deleted_at ?? null,
        ...(data.driving_instructors && {
          driving_instructors: {
            connect: data.driving_instructors.map(id => ({ id })),
          },
        }),
      },
      include: {
        driving_instructors: true,
        classes: true,
        appointments: true,
      },
    });

    return vehicle;
  };

  /**
   * Create a user with account and proper roles/permissions
   */
  const createUserWithAccountAndRoles = async (
    overrides: Partial<{
      email: string;
      isAdmin: boolean;
      permissions: string[];
    }> = {}
  ) => {
    const email = overrides.email || testDataGenerators.email();

    // Create user
    const user = await testPrisma.user.create({
      data: {
        first_name: "Test",
        last_name: "User",
        email,
      },
    });

    // Create account
    const account = await testPrisma.account.create({
      data: {
        email,
        password: hashedPassword,
        entity_type: "USER",
        entity_id: user.id,
        email_verified: true,
        is_active: true,
      },
    });

    // Get or create appropriate role with permissions
    // Use unique role names per test file to avoid conflicts when tests run in parallel
    let roleName = `${overrides.isAdmin ? "ADMIN" : "USER"}_vehicles_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let role = await testPrisma.role.findFirst({
      where: { name: roleName },
    });

    if (!role) {
      role = await testPrisma.role.create({
        data: {
          name: roleName,
          description: `${roleName} role for testing`,
        },
      });
    }

    // Create permissions for vehicle management if admin
    if (overrides.isAdmin) {
      const vehiclePermissions = [
        "READ_VEHICLES",
        "CREATE_VEHICLES",
        "UPDATE_VEHICLES",
        "DELETE_VEHICLES",
        "READ_INSTRUCTORS",
        "CREATE_INSTRUCTORS",
        "UPDATE_INSTRUCTORS",
        "READ_CLASSES",
        "CREATE_CLASSES",
        "READ_APPOINTMENTS",
        "CREATE_APPOINTMENTS",
      ];

      for (const permName of vehiclePermissions) {
        let permission = await testPrisma.permission.findFirst({
          where: { name: permName },
        });

        if (!permission) {
          permission = await testPrisma.permission.create({
            data: {
              name: permName,
              description: `Permission to ${permName.toLowerCase().replace(/_/g, " ")}`,
            },
          });
        }

        // Connect permission to role if not already connected via RolePermission junction table
        const existingLink = await testPrisma.rolePermission.findFirst({
          where: {
            role_id: role.id,
            permission_id: permission.id,
          },
        });

        if (!existingLink) {
          await testPrisma.rolePermission.create({
            data: {
              role_id: role.id,
              permission_id: permission.id,
            },
          });
        }
      }
    }

    // Connect role to account
    await testPrisma.accountRole.create({
      data: {
        account_id: account.id,
        role_id: role.id,
      },
    });

    // Login to get tokens
    const loginResponse = await request(app).post("/api/v1/accounts/login").send({
      email,
      password: testPassword,
    });

    // Extract cookies for authentication
    const cookies = loginResponse.headers["set-cookie"];
    let accessToken = "";

    if (cookies) {
      const accessTokenCookie = Array.isArray(cookies)
        ? cookies.find((c: string) => c.startsWith("accessToken="))
        : cookies.startsWith("accessToken=")
          ? cookies
          : undefined;
      if (accessTokenCookie) {
        accessToken = accessTokenCookie.split(";")[0].replace("accessToken=", "");
      }
    }

    // Also check body for token info
    if (!accessToken && loginResponse.body?.data?.accessToken) {
      accessToken = loginResponse.body.data.accessToken;
    }

    return {
      id: account.id,
      email,
      accessToken,
      user,
      account,
    };
  };

  /**
   * Create a test branch
   */
  const createTestBranch = async () => {
    const branch = await testPrisma.branch.create({
      data: {
        name: `Test Branch ${Date.now()}`,
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        country: "Germany",
      },
    });
    return branch;
  };

  /**
   * Create a test class (license class like B, BE, A, etc.)
   */
  const createTestClass = async () => {
    const classRecord = await testPrisma.class.create({
      data: {
        id: `C${Date.now().toString().slice(-5)}`,
        name: `Class B ${Date.now()}`,
        description: "Standard car license",
        category: "CAR",
      },
    });
    return classRecord;
  };

  /**
   * Create a test instructor
   */
  const createTestInstructorInDb = async (branchId: string) => {
    const instructorId = `I${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 100)}`;
    const email = testDataGenerators.email();

    const instructor = await testPrisma.drivingInstructor.create({
      data: {
        id: instructorId,
        first_name: "Test",
        last_name: `Instructor ${instructorId}`,
        email,
        telephone: testDataGenerators.phone(),
        gender: "male",
        birthday: "1980-01-01",
        branches: { connect: [{ id: branchId }] },
        training_classes: ["B", "BE"],
      },
    });
    return instructor;
  };

  /**
   * Create a training appointment for testing availability
   */
  const createTestAppointment = async (params: {
    vehicleId: string;
    instructorId: string;
    studentId: string;
    classId: string;
    start: Date;
    end: Date;
  }) => {
    const appointment = await testPrisma.trainingAppointment.create({
      data: {
        type: "FAHRSTUNDE",
        vehicle_id: params.vehicleId,
        instructor_id: params.instructorId,
        student_id: params.studentId,
        class_id: params.classId,
        start: params.start,
        end: params.end,
      },
    });
    return appointment;
  };

  /**
   * Create a test student
   */
  const createTestStudentInDb = async (branchId: string) => {
    const studentId = `S${Date.now().toString().slice(-5)}${Math.floor(Math.random() * 100)}`;
    const email = testDataGenerators.email();

    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: `Student ${studentId}`,
        email,
        telephone: testDataGenerators.phone(),
        gender: "male",
        birthday: "2000-01-01",
        branch_id: branchId,
        address: "Test Street 123",
        city: "Berlin",
        postcode: "10115",
      },
    });
    return student;
  };

  /**
   * Make authenticated request helper
   */
  const authRequest = (token: string) => ({
    get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${token}`),
    post: (url: string) => request(app).post(url).set("Authorization", `Bearer ${token}`),
    patch: (url: string) => request(app).patch(url).set("Authorization", `Bearer ${token}`),
    delete: (url: string) => request(app).delete(url).set("Authorization", `Bearer ${token}`),
  });

  beforeAll(async () => {
    // Create real app
    app = createServer();

    // Setup test database
    await setupTestDatabase();

    // Hash password for test accounts
    hashedPassword = await bcrypt.hash(testPassword, 10);

    // Create shared test fixtures
    testBranch = await createTestBranch();
    testClass = await createTestClass();
    testInstructor = await createTestInstructorInDb(testBranch.id);
    testInstructor2 = await createTestInstructorInDb(testBranch.id);

    // Create admin and regular user accounts
    adminAccount = await createUserWithAccountAndRoles({ isAdmin: true });
    regularAccount = await createUserWithAccountAndRoles({ isAdmin: false });
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean vehicles and appointments before each test
    // Keep users, accounts, roles, permissions, branches, classes, and instructors
    await testPrisma.trainingAppointment.deleteMany({});
    await testPrisma.vehicle.deleteMany({});
  });

  // ============================================
  // SECTION 1: Vehicle CRUD Operations
  // ============================================

  describe("Vehicle CRUD Operations", () => {
    describe("POST /api/v1/fahrschule/vehicles - Create Vehicle", () => {
      it("should create a vehicle with all required fields", async () => {
        const vehicleData = generateVehicleData();

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(201);
        expect(response.body).toHaveProperty("id");
        expect(response.body.name).toBe(vehicleData.name);
        expect(response.body.license_plate).toBe(vehicleData.license_plate);
        expect(response.body.transmission).toBe(vehicleData.transmission);
        expect(response.body.brand).toBe(vehicleData.brand);
        expect(response.body.model).toBe(vehicleData.model);

        // Verify in database
        const dbVehicle = await testPrisma.vehicle.findUnique({
          where: { id: response.body.id },
        });
        expect(dbVehicle).not.toBeNull();
        expect(dbVehicle?.name).toBe(vehicleData.name);
        expect(dbVehicle?.status).toBe(VehicleStatus.ACTIVE);
      });

      it("should create a vehicle with instructor assignments", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          driving_instructors: [testInstructor.id],
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(201);
        expect(response.body.driving_instructors).toBeDefined();
        expect(response.body.driving_instructors).toHaveLength(1);
        expect(response.body.driving_instructors[0].id).toBe(testInstructor.id);
      });

      it("should create a vehicle with class assignments", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          classes: [testClass.id],
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(201);
        expect(response.body.classes).toBeDefined();
        expect(response.body.classes).toHaveLength(1);
        expect(response.body.classes[0].id).toBe(testClass.id);
      });

      it("should create a vehicle with optional fields", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          seats: 5,
          current_millage: "50000",
          maintenance_notes: "Regular oil change needed",
          purchase_date: new Date().toISOString(),
          registration_date: new Date().toISOString(),
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(201);
        expect(response.body.seats).toBe(5);
        expect(response.body.current_millage).toBe("50000");
        expect(response.body.maintenance_notes).toBe("Regular oil change needed");
      });
    });

    describe("GET /api/v1/fahrschule/vehicles - List Vehicles", () => {
      it("should return all active vehicles", async () => {
        // Create multiple vehicles
        await createVehicleInDb({ name: "Vehicle A" });
        await createVehicleInDb({ name: "Vehicle B" });
        await createVehicleInDb({ name: "Vehicle C" });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles"
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBeGreaterThanOrEqual(3);
      });

      it("should not return soft-deleted vehicles", async () => {
        // Create active and deleted vehicles
        const activeVehicle = await createVehicleInDb({ name: "Active Vehicle" });
        await createVehicleInDb({
          name: "Deleted Vehicle",
          deleted_at: new Date(),
        });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles"
        );

        expect(response.status).toBe(200);
        const vehicleIds = response.body.map((v: any) => v.id);
        expect(vehicleIds).toContain(activeVehicle.id);
        // The deleted vehicle should not be in the list
        const deletedVehicles = response.body.filter((v: any) => v.name === "Deleted Vehicle");
        expect(deletedVehicles.length).toBe(0);
      });

      it("should include related instructors and classes", async () => {
        const vehicle = await createVehicleInDb({
          driving_instructors: [testInstructor.id],
        });

        // Also connect the class
        await testPrisma.vehicle.update({
          where: { id: vehicle.id },
          data: {
            classes: {
              connect: { id: testClass.id },
            },
          },
        });

        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles"
        );

        expect(response.status).toBe(200);
        const foundVehicle = response.body.find((v: any) => v.id === vehicle.id);
        expect(foundVehicle).toBeDefined();
        expect(foundVehicle.driving_instructors).toBeDefined();
        expect(foundVehicle.classes).toBeDefined();
      });
    });

    describe("GET /api/v1/fahrschule/vehicles/:id - Get Vehicle by ID", () => {
      it("should return a specific vehicle by ID", async () => {
        const vehicle = await createVehicleInDb();

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/${vehicle.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(vehicle.id);
        expect(response.body.name).toBe(vehicle.name);
        expect(response.body.license_plate).toBe(vehicle.license_plate);
      });

      it("should return vehicle with all related data", async () => {
        const vehicle = await createVehicleInDb({
          driving_instructors: [testInstructor.id],
        });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/${vehicle.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.driving_instructors).toBeDefined();
        expect(response.body.classes).toBeDefined();
        expect(response.body.appointments).toBeDefined();
      });

      it("should return 404 for non-existent vehicle", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles/non-existent-id"
        );

        expect(response.status).toBe(404);
      });

      it("should return 404 for soft-deleted vehicle", async () => {
        const vehicle = await createVehicleInDb({
          deleted_at: new Date(),
        });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/${vehicle.id}`
        );

        expect(response.status).toBe(404);
      });
    });

    describe("PATCH /api/v1/fahrschule/vehicles/:id - Update Vehicle", () => {
      it("should update vehicle basic details", async () => {
        const vehicle = await createVehicleInDb();
        const updateData = {
          id: vehicle.id,
          color: "Blue",
          current_millage: "75000",
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.color).toBe("Blue");
        expect(response.body.current_millage).toBe("75000");

        // Verify in database
        const dbVehicle = await testPrisma.vehicle.findUnique({
          where: { id: vehicle.id },
        });
        expect(dbVehicle?.color).toBe("Blue");
      });

      it("should update vehicle instructor assignments", async () => {
        const vehicle = await createVehicleInDb({
          driving_instructors: [testInstructor.id],
        });

        // Change to different instructor
        const updateData = {
          id: vehicle.id,
          driving_instructors: [testInstructor2.id],
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.driving_instructors).toHaveLength(1);
        expect(response.body.driving_instructors[0].id).toBe(testInstructor2.id);
      });

      it("should update vehicle with multiple instructors", async () => {
        const vehicle = await createVehicleInDb();

        const updateData = {
          id: vehicle.id,
          driving_instructors: [testInstructor.id, testInstructor2.id],
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send(updateData);

        expect(response.status).toBe(200);
        expect(response.body.driving_instructors).toHaveLength(2);
        const instructorIds = response.body.driving_instructors.map((i: any) => i.id);
        expect(instructorIds).toContain(testInstructor.id);
        expect(instructorIds).toContain(testInstructor2.id);
      });

      it("should return error when updating non-existent vehicle", async () => {
        const updateData = {
          id: "non-existent-id",
          color: "Red",
        };

        const response = await authRequest(adminAccount.accessToken)
          .patch("/api/v1/fahrschule/vehicles/non-existent-id")
          .send(updateData);

        // Should return 404 or 500 depending on error handling
        expect([404, 500]).toContain(response.status);
      });
    });

    describe("POST /api/v1/fahrschule/vehicles/delete - Soft Delete Vehicle", () => {
      it("should soft delete a vehicle", async () => {
        const vehicle = await createVehicleInDb();

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles/delete")
          .send({ id: [vehicle.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted).toBeDefined();
        expect(response.body.records).toContain(vehicle.id);

        // Verify soft delete in database
        const dbVehicle = await testPrisma.vehicle.findUnique({
          where: { id: vehicle.id },
        });
        expect(dbVehicle?.deleted_at).not.toBeNull();
      });

      it("should soft delete multiple vehicles", async () => {
        const vehicle1 = await createVehicleInDb();
        const vehicle2 = await createVehicleInDb();

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles/delete")
          .send({ id: [vehicle1.id, vehicle2.id] });

        expect(response.status).toBe(200);
        expect(response.body.deleted.count).toBe(2);

        // Verify in database
        const dbVehicle1 = await testPrisma.vehicle.findUnique({
          where: { id: vehicle1.id },
        });
        const dbVehicle2 = await testPrisma.vehicle.findUnique({
          where: { id: vehicle2.id },
        });
        expect(dbVehicle1?.deleted_at).not.toBeNull();
        expect(dbVehicle2?.deleted_at).not.toBeNull();
      });

      it("should return error when deleting non-existent vehicles", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles/delete")
          .send({ id: ["non-existent-1", "non-existent-2"] });

        expect(response.status).toBe(404);
      });

      it("should return error when no IDs provided", async () => {
        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles/delete")
          .send({ id: [] });

        expect(response.status).toBe(400);
      });
    });
  });

  // ============================================
  // SECTION 2: Vehicle Status Management
  // ============================================

  describe("Vehicle Status Management", () => {
    it("should create vehicle with default ACTIVE status", async () => {
      const vehicleData = generateVehicleData();
      delete (vehicleData as any).status; // Remove status to test default

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/vehicles")
        .send(vehicleData);

      expect(response.status).toBe(201);

      // Verify in database
      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: response.body.id },
      });
      expect(dbVehicle?.status).toBe(VehicleStatus.ACTIVE);
    });

    it("should update vehicle status to IN_MAINTENANCE", async () => {
      const vehicle = await createVehicleInDb({ status: VehicleStatus.ACTIVE });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          status: VehicleStatus.IN_MAINTENANCE,
          maintenance_notes: "Engine repair needed",
        });

      expect(response.status).toBe(200);

      // Verify in database
      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
      expect(dbVehicle?.status).toBe(VehicleStatus.IN_MAINTENANCE);
      expect(dbVehicle?.maintenance_notes).toBe("Engine repair needed");
    });

    it("should update vehicle status to ARCHIVED", async () => {
      const vehicle = await createVehicleInDb({ status: VehicleStatus.ACTIVE });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          status: VehicleStatus.ARCHIVED,
        });

      expect(response.status).toBe(200);

      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
      expect(dbVehicle?.status).toBe(VehicleStatus.ARCHIVED);
    });

    it("should restore vehicle from ARCHIVED to ACTIVE", async () => {
      const vehicle = await createVehicleInDb({ status: VehicleStatus.ARCHIVED });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          status: VehicleStatus.ACTIVE,
        });

      expect(response.status).toBe(200);

      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
      expect(dbVehicle?.status).toBe(VehicleStatus.ACTIVE);
    });

    it("should restore vehicle from IN_MAINTENANCE to ACTIVE", async () => {
      const vehicle = await createVehicleInDb({ status: VehicleStatus.IN_MAINTENANCE });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          status: VehicleStatus.ACTIVE,
          maintenance_notes: "Repair completed",
        });

      expect(response.status).toBe(200);

      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
      expect(dbVehicle?.status).toBe(VehicleStatus.ACTIVE);
    });
  });

  // ============================================
  // SECTION 3: Instructor-Vehicle Assignments
  // ============================================

  describe("Instructor-Vehicle Assignments", () => {
    it("should assign a vehicle to an instructor", async () => {
      const vehicle = await createVehicleInDb();

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          driving_instructors: [testInstructor.id],
        });

      expect(response.status).toBe(200);
      expect(response.body.driving_instructors).toHaveLength(1);
      expect(response.body.driving_instructors[0].id).toBe(testInstructor.id);

      // Verify relationship in database
      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
        include: { driving_instructors: true },
      });
      expect(dbVehicle?.driving_instructors).toHaveLength(1);
    });

    it("should allow multiple instructors to share a vehicle", async () => {
      const vehicle = await createVehicleInDb();

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          driving_instructors: [testInstructor.id, testInstructor2.id],
        });

      expect(response.status).toBe(200);
      expect(response.body.driving_instructors).toHaveLength(2);
    });

    it("should remove vehicle from instructor", async () => {
      const vehicle = await createVehicleInDb({
        driving_instructors: [testInstructor.id, testInstructor2.id],
      });

      // Remove testInstructor2, keep only testInstructor
      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          driving_instructors: [testInstructor.id],
        });

      expect(response.status).toBe(200);
      expect(response.body.driving_instructors).toHaveLength(1);
      expect(response.body.driving_instructors[0].id).toBe(testInstructor.id);
    });

    it("should remove all instructors from vehicle", async () => {
      const vehicle = await createVehicleInDb({
        driving_instructors: [testInstructor.id],
      });

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          driving_instructors: [],
        });

      expect(response.status).toBe(200);
      expect(response.body.driving_instructors).toHaveLength(0);
    });

    it("should return error when assigning to non-existent instructor", async () => {
      const vehicle = await createVehicleInDb();

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          driving_instructors: ["non-existent-instructor-id"],
        });

      expect(response.status).toBe(404);
    });

    it("should create vehicle with instructor assignment in single request", async () => {
      const vehicleData = {
        ...generateVehicleData(),
        driving_instructors: [testInstructor.id],
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/vehicles")
        .send(vehicleData);

      expect(response.status).toBe(201);
      expect(response.body.driving_instructors).toHaveLength(1);
      expect(response.body.driving_instructors[0].id).toBe(testInstructor.id);
    });
  });

  // ============================================
  // SECTION 4: Vehicle Availability
  // ============================================

  describe("Vehicle Availability", () => {
    let testStudent: { id: string };

    beforeAll(async () => {
      testStudent = await createTestStudentInDb(testBranch.id);
    });

    describe("GET /api/v1/fahrschule/vehicles/availability/:id - Check Availability", () => {
      it("should return available for vehicle with no appointments", async () => {
        const vehicle = await createVehicleInDb();
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(10, 0, 0, 0);

        const endTime = new Date(tomorrow);
        endTime.setHours(11, 30, 0, 0);

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/availability/${vehicle.id}?start=${tomorrow.toISOString()}&end=${endTime.toISOString()}`
        );

        expect(response.status).toBe(200);
        expect(response.body.isAvailable).toBe(true);
      });

      it("should return unavailable for vehicle with conflicting appointment", async () => {
        const vehicle = await createVehicleInDb();

        // Create an appointment for the vehicle
        const appointmentStart = new Date();
        appointmentStart.setDate(appointmentStart.getDate() + 1);
        appointmentStart.setHours(10, 0, 0, 0);

        const appointmentEnd = new Date(appointmentStart);
        appointmentEnd.setHours(11, 30, 0, 0);

        await createTestAppointment({
          vehicleId: vehicle.id,
          instructorId: testInstructor.id,
          studentId: testStudent.id,
          classId: testClass.id,
          start: appointmentStart,
          end: appointmentEnd,
        });

        // Check availability for overlapping time slot
        const checkStart = new Date(appointmentStart);
        checkStart.setMinutes(30); // 10:30 - overlaps with 10:00-11:30
        const checkEnd = new Date(checkStart);
        checkEnd.setHours(12, 0, 0, 0);

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/availability/${vehicle.id}?start=${checkStart.toISOString()}&end=${checkEnd.toISOString()}`
        );

        expect(response.status).toBe(200);
        expect(response.body.isAvailable).toBe(false);
      });

      it("should return available for non-overlapping time slot", async () => {
        const vehicle = await createVehicleInDb();

        // Create an appointment
        const appointmentStart = new Date();
        appointmentStart.setDate(appointmentStart.getDate() + 1);
        appointmentStart.setHours(10, 0, 0, 0);

        const appointmentEnd = new Date(appointmentStart);
        appointmentEnd.setHours(11, 30, 0, 0);

        await createTestAppointment({
          vehicleId: vehicle.id,
          instructorId: testInstructor.id,
          studentId: testStudent.id,
          classId: testClass.id,
          start: appointmentStart,
          end: appointmentEnd,
        });

        // Check availability for afternoon slot (no conflict)
        const checkStart = new Date(appointmentStart);
        checkStart.setHours(14, 0, 0, 0);
        const checkEnd = new Date(checkStart);
        checkEnd.setHours(15, 30, 0, 0);

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/availability/${vehicle.id}?start=${checkStart.toISOString()}&end=${checkEnd.toISOString()}`
        );

        expect(response.status).toBe(200);
        expect(response.body.isAvailable).toBe(true);
      });

      it("should return unavailable for IN_MAINTENANCE vehicle", async () => {
        const vehicle = await createVehicleInDb({ status: VehicleStatus.IN_MAINTENANCE });

        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(10, 0, 0, 0);

        const endTime = new Date(tomorrow);
        endTime.setHours(11, 30, 0, 0);

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/availability/${vehicle.id}?start=${tomorrow.toISOString()}&end=${endTime.toISOString()}`
        );

        expect(response.status).toBe(200);
        expect(response.body.isAvailable).toBe(false);
      });

      it("should return error for non-existent vehicle", async () => {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/availability/non-existent?start=${tomorrow.toISOString()}&end=${tomorrow.toISOString()}`
        );

        expect([400, 404]).toContain(response.status);
      });

      it("should return error when dates not provided", async () => {
        const vehicle = await createVehicleInDb();

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/availability/${vehicle.id}`
        );

        expect(response.status).toBe(400);
      });
    });

    describe("GET /api/v1/fahrschule/vehicles/:id/appointments - Get Vehicle Appointments", () => {
      it("should return all appointments for a vehicle", async () => {
        const vehicle = await createVehicleInDb();

        // Create multiple appointments
        const day1 = new Date();
        day1.setDate(day1.getDate() + 1);
        day1.setHours(10, 0, 0, 0);
        const day1End = new Date(day1);
        day1End.setHours(11, 30, 0, 0);

        const day2 = new Date();
        day2.setDate(day2.getDate() + 2);
        day2.setHours(14, 0, 0, 0);
        const day2End = new Date(day2);
        day2End.setHours(15, 30, 0, 0);

        await createTestAppointment({
          vehicleId: vehicle.id,
          instructorId: testInstructor.id,
          studentId: testStudent.id,
          classId: testClass.id,
          start: day1,
          end: day1End,
        });

        await createTestAppointment({
          vehicleId: vehicle.id,
          instructorId: testInstructor.id,
          studentId: testStudent.id,
          classId: testClass.id,
          start: day2,
          end: day2End,
        });

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/${vehicle.id}/appointments`
        );

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(response.body.length).toBe(2);
      });

      it("should filter appointments by date range", async () => {
        const vehicle = await createVehicleInDb();

        // Create appointments on different days
        const day1 = new Date();
        day1.setDate(day1.getDate() + 1);
        day1.setHours(10, 0, 0, 0);
        const day1End = new Date(day1);
        day1End.setHours(11, 30, 0, 0);

        const day5 = new Date();
        day5.setDate(day5.getDate() + 5);
        day5.setHours(14, 0, 0, 0);
        const day5End = new Date(day5);
        day5End.setHours(15, 30, 0, 0);

        await createTestAppointment({
          vehicleId: vehicle.id,
          instructorId: testInstructor.id,
          studentId: testStudent.id,
          classId: testClass.id,
          start: day1,
          end: day1End,
        });

        await createTestAppointment({
          vehicleId: vehicle.id,
          instructorId: testInstructor.id,
          studentId: testStudent.id,
          classId: testClass.id,
          start: day5,
          end: day5End,
        });

        // Query only for first 3 days
        const rangeStart = new Date();
        rangeStart.setDate(rangeStart.getDate());
        const rangeEnd = new Date();
        rangeEnd.setDate(rangeEnd.getDate() + 3);

        const response = await authRequest(adminAccount.accessToken).get(
          `/api/v1/fahrschule/vehicles/${vehicle.id}/appointments?start=${rangeStart.toISOString()}&end=${rangeEnd.toISOString()}`
        );

        expect(response.status).toBe(200);
        expect(response.body.length).toBe(1); // Only the first appointment should be returned
      });

      it("should return 404 for non-existent vehicle", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles/non-existent/appointments"
        );

        expect(response.status).toBe(404);
      });
    });
  });

  // ============================================
  // SECTION 5: Error Handling and Validation
  // ============================================

  describe("Error Handling and Validation", () => {
    describe("Duplicate License Plate Validation", () => {
      it("should reject creating vehicle with duplicate name", async () => {
        const existingVehicle = await createVehicleInDb();

        const vehicleData = {
          ...generateVehicleData(),
          name: existingVehicle.name, // Use same name
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(400);
      });
    });

    describe("Required Field Validation", () => {
      it("should reject vehicle without name", async () => {
        const vehicleData = generateVehicleData();
        delete (vehicleData as any).name;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(400);
      });

      it("should reject vehicle without license plate", async () => {
        const vehicleData = generateVehicleData();
        delete (vehicleData as any).license_plate;

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(400);
      });
    });

    describe("Field Length Validation", () => {
      it("should reject vehicle with name exceeding max length", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          name: "A".repeat(101), // Exceeds 50 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(400);
      });

      it("should reject vehicle with license plate exceeding max length", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          license_plate: "A".repeat(35), // Exceeds 30 char limit
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(400);
      });
    });

    describe("Invalid ID Validation", () => {
      it("should reject update with invalid class IDs", async () => {
        const vehicle = await createVehicleInDb();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send({
            id: vehicle.id,
            classes: ["invalid-class-id-1", "invalid-class-id-2"],
          });

        expect(response.status).toBe(404);
      });

      it("should reject update with invalid instructor IDs", async () => {
        const vehicle = await createVehicleInDb();

        const response = await authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send({
            id: vehicle.id,
            driving_instructors: ["invalid-instructor-id"],
          });

        expect(response.status).toBe(404);
      });
    });

    describe("Authentication and Authorization", () => {
      it("should reject request without authentication", async () => {
        const response = await request(app).get("/api/v1/fahrschule/vehicles");

        expect(response.status).toBe(401);
      });

      it("should reject request with invalid token", async () => {
        const response = await request(app)
          .get("/api/v1/fahrschule/vehicles")
          .set("Authorization", "Bearer invalid-token");

        expect(response.status).toBe(401);
      });
    });

    describe("Year Format Validation", () => {
      it("should accept valid 4-digit year", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          year: "2023",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(201);
        expect(response.body.year).toBe("2023");
      });

      it("should reject invalid year format", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          year: "23", // Not 4 digits
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(400);
      });
    });

    describe("Empty Strings Handling", () => {
      it("should allow empty year string", async () => {
        const vehicleData = {
          ...generateVehicleData(),
          year: "",
        };

        const response = await authRequest(adminAccount.accessToken)
          .post("/api/v1/fahrschule/vehicles")
          .send(vehicleData);

        expect(response.status).toBe(201);
      });
    });
  });

  // ============================================
  // SECTION 6: Form Dependencies
  // ============================================

  describe("Form Dependencies", () => {
    describe("GET /api/v1/fahrschule/vehicles/form-dependencies", () => {
      it("should return instructors and classes for vehicle form", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles/form-dependencies"
        );

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("instructors");
        expect(response.body).toHaveProperty("classes");
        expect(Array.isArray(response.body.instructors)).toBe(true);
        expect(Array.isArray(response.body.classes)).toBe(true);
      });

      it("should include our test instructor in dependencies", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles/form-dependencies"
        );

        expect(response.status).toBe(200);
        const instructorIds = response.body.instructors.map((i: any) => i.id);
        expect(instructorIds).toContain(testInstructor.id);
      });

      it("should include our test class in dependencies", async () => {
        const response = await authRequest(adminAccount.accessToken).get(
          "/api/v1/fahrschule/vehicles/form-dependencies"
        );

        expect(response.status).toBe(200);
        const classIds = response.body.classes.map((c: any) => c.id);
        expect(classIds).toContain(testClass.id);
      });
    });
  });

  // ============================================
  // SECTION 7: Edge Cases and Special Scenarios
  // ============================================

  describe("Edge Cases and Special Scenarios", () => {
    it("should handle creating vehicle with all optional fields", async () => {
      const fullVehicleData = {
        name: `Full Vehicle ${Date.now()}`,
        license_plate: `B-FULL-${Math.floor(1000 + Math.random() * 9000)}`,
        transmission: "AUTOMATIC",
        chassis_no: `WVWZZZ${Math.random().toString(36).slice(2, 11).toUpperCase()}`,
        brand: "Mercedes",
        model: "C-Class",
        year: "2024",
        color: "Black",
        fuel_type: "Electric",
        seats: 5,
        current_millage: "1000",
        vehicle_type: "PKW",
        maintenance_notes: "New vehicle, no maintenance needed",
        purchase_date: new Date().toISOString(),
        registration_date: new Date().toISOString(),
        insurance_expiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        next_inspection_date: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
        driving_instructors: [testInstructor.id],
        classes: [testClass.id],
      };

      const response = await authRequest(adminAccount.accessToken)
        .post("/api/v1/fahrschule/vehicles")
        .send(fullVehicleData);

      expect(response.status).toBe(201);
      expect(response.body.brand).toBe("Mercedes");
      expect(response.body.model).toBe("C-Class");
      expect(response.body.seats).toBe(5);
      expect(response.body.fuel_type).toBe("Electric");
    });

    it("should handle updating vehicle to clear optional fields", async () => {
      const vehicle = await createVehicleInDb({
        color: "Red",
      });

      // Update to clear color (set to empty)
      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          color: "",
        });

      expect(response.status).toBe(200);
    });

    it("should handle concurrent vehicle updates", async () => {
      const vehicle = await createVehicleInDb();

      // Make concurrent update requests
      const updatePromises = [
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send({ id: vehicle.id, color: "Red" }),
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send({ id: vehicle.id, color: "Blue" }),
        authRequest(adminAccount.accessToken)
          .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
          .send({ id: vehicle.id, color: "Green" }),
      ];

      const responses = await Promise.all(updatePromises);

      // All should succeed (last one wins in DB)
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });

      // Final state should be one of the colors
      const dbVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
      expect(["Red", "Blue", "Green"]).toContain(dbVehicle?.color);
    });

    it("should handle very long maintenance notes", async () => {
      const vehicle = await createVehicleInDb();
      const longNotes = "Maintenance note. ".repeat(200); // ~3600 characters

      const response = await authRequest(adminAccount.accessToken)
        .patch(`/api/v1/fahrschule/vehicles/${vehicle.id}`)
        .send({
          id: vehicle.id,
          maintenance_notes: longNotes,
        });

      expect(response.status).toBe(200);
      expect(response.body.maintenance_notes).toBe(longNotes);
    });

    it("should maintain vehicle order when listing", async () => {
      // Create vehicles with specific names for ordering test
      await createVehicleInDb({ name: "Alpha Vehicle" });
      await createVehicleInDb({ name: "Beta Vehicle" });
      await createVehicleInDb({ name: "Gamma Vehicle" });

      const response = await authRequest(adminAccount.accessToken).get(
        "/api/v1/fahrschule/vehicles"
      );

      expect(response.status).toBe(200);

      // Find our test vehicles
      const ourVehicles = response.body.filter((v: any) =>
        ["Alpha Vehicle", "Beta Vehicle", "Gamma Vehicle"].includes(v.name)
      );

      // Should be ordered alphabetically by name (as per service)
      expect(ourVehicles.length).toBe(3);
      expect(ourVehicles[0].name).toBe("Alpha Vehicle");
      expect(ourVehicles[1].name).toBe("Beta Vehicle");
      expect(ourVehicles[2].name).toBe("Gamma Vehicle");
    });
  });
});
