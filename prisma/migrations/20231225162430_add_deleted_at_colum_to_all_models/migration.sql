-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Instructor" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Permission" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Role" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "RolePermission" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Theme" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deleted_at" TIMESTAMP;

-- AlterTable
ALTER TABLE "UserRole" ADD COLUMN     "deleted_at" TIMESTAMP;
