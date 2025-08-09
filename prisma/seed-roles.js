import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function seedRoles() {
  try {
    console.log("🌱 Seeding roles...");

    // Create basic roles
    const roles = [
      {
        name: "SUPER_ADMIN",
        description: "Super-Administrator mit vollständigem Zugriff",
      },
      { name: "ADMIN", description: "Administrator mit Verwaltungszugriff" },
      {
        name: "MANAGER",
        description: "Manager mit eingeschränktem Admin-Zugriff",
      },
      { name: "USER", description: "Regulärer Benutzer mit Grundzugriff" },
      { name: "INSTRUCTOR", description: "Fahrlehrer" },
      { name: "STUDENT", description: "Fahrschüler" },
    ];

    // Create permissions
    const permissions = [
      { name: "READ_USERS", description: "Benutzerdaten lesen" },
      {
        name: "WRITE_USERS",
        description: "Benutzerdaten erstellen/aktualisieren",
      },
      { name: "DELETE_USERS", description: "Benutzerdaten löschen" },
      { name: "MANAGE_ROLES", description: "Benutzerrollen verwalten" },
      { name: "READ_REPORTS", description: "Berichte anzeigen" },
      { name: "MANAGE_SYSTEM", description: "Systemverwaltung" },
      { name: "TEACH_LESSONS", description: "Fahrstunden durchführen" },
      { name: "BOOK_LESSONS", description: "Fahrstunden buchen" },
    ];

    // Create roles if they don't exist
    for (const roleData of roles) {
      const existingRole = await prisma.role.findFirst({
        where: { name: roleData.name },
      });

      if (!existingRole) {
        await prisma.role.create({
          data: {
            name: roleData.name,
            description: roleData.description,
          },
        });
        console.log(`✅ Created role: ${roleData.name}`);
      } else {
        console.log(`⏭️  Role already exists: ${roleData.name}`);
      }
    }

    // Create permissions if they don't exist
    for (const permData of permissions) {
      const existingPerm = await prisma.permission.findFirst({
        where: { name: permData.name },
      });

      if (!existingPerm) {
        await prisma.permission.create({
          data: {
            name: permData.name,
            description: permData.description,
          },
        });
        console.log(`✅ Created permission: ${permData.name}`);
      } else {
        console.log(`⏭️  Permission already exists: ${permData.name}`);
      }
    }

    // Assign permissions to roles
    const rolePermissions = [
      {
        roleName: "SUPER_ADMIN",
        permissions: [
          "READ_USERS",
          "WRITE_USERS",
          "DELETE_USERS",
          "MANAGE_ROLES",
          "READ_REPORTS",
          "MANAGE_SYSTEM",
          "TEACH_LESSONS",
          "BOOK_LESSONS",
        ],
      },
      {
        roleName: "ADMIN",
        permissions: [
          "READ_USERS",
          "WRITE_USERS",
          "DELETE_USERS",
          "READ_REPORTS",
          "TEACH_LESSONS",
          "BOOK_LESSONS",
        ],
      },
      {
        roleName: "MANAGER",
        permissions: [
          "READ_USERS",
          "WRITE_USERS",
          "READ_REPORTS",
          "TEACH_LESSONS",
          "BOOK_LESSONS",
        ],
      },
      {
        roleName: "USER",
        permissions: ["READ_USERS", "BOOK_LESSONS"],
      },
      {
        roleName: "INSTRUCTOR",
        permissions: ["READ_USERS", "TEACH_LESSONS", "BOOK_LESSONS"],
      },
      {
        roleName: "STUDENT",
        permissions: ["READ_USERS", "BOOK_LESSONS"],
      },
    ];

    for (const rolePermConfig of rolePermissions) {
      const role = await prisma.role.findFirst({
        where: { name: rolePermConfig.roleName },
      });

      if (role) {
        for (const permName of rolePermConfig.permissions) {
          const permission = await prisma.permission.findFirst({
            where: { name: permName },
          });

          if (permission) {
            const existingAssignment = await prisma.rolePermission.findFirst({
              where: {
                role_id: role.id,
                permission_id: permission.id,
                deleted_at: null,
              },
            });

            if (!existingAssignment) {
              await prisma.rolePermission.create({
                data: {
                  role_id: role.id,
                  permission_id: permission.id,
                },
              });
              console.log(
                `🔗 Assigned permission ${permName} to role ${rolePermConfig.roleName}`
              );
            }
          }
        }
      }
    }

    console.log("🎉 Role seeding completed successfully!");

    // Display summary
    const totalRoles = await prisma.role.count({ where: { deleted_at: null } });
    const totalPermissions = await prisma.permission.count({
      where: { deleted_at: null },
    });

    console.log(`📊 Summary:`);
    console.log(`   - Roles: ${totalRoles}`);
    console.log(`   - Permissions: ${totalPermissions}`);
  } catch (error) {
    console.error("❌ Error seeding roles:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedRoles();
