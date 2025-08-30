-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."Day" AS ENUM ('Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag');

-- CreateEnum
CREATE TYPE "public"."InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "public"."TrainingAppointmentStatus" AS ENUM ('PLANNED', 'COMPLETED', 'CANCELLED', 'PENDING', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "public"."Action" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateEnum
CREATE TYPE "public"."LessonStatus" AS ENUM ('GEPLANT', 'ABGESCHLOSSEN', 'VERPASST', 'ABGESAGT', 'VERSCHOBEN', 'ARCHIVIERT');

-- CreateEnum
CREATE TYPE "public"."PaymentType" AS ENUM ('CREDIT', 'STANDARD');

-- CreateEnum
CREATE TYPE "public"."CreditTransactionType" AS ENUM ('TOP_UP', 'DEDUCTION', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "public"."UserStatus" AS ENUM ('AKTIV', 'DEAKTIVIERT', 'AUSSTEHEND');

-- CreateEnum
CREATE TYPE "public"."PriceListEntryCategory" AS ENUM ('THEORIE', 'PRAXIS', 'SONDERFAHRT', 'GEBÜHR', 'VERMISST', 'MATERIAL', 'SONSTIGE', 'PRÜFUNG');

-- CreateEnum
CREATE TYPE "public"."EntityType" AS ENUM ('USER', 'STUDENT', 'INSTRUCTOR');

-- CreateEnum
CREATE TYPE "public"."DocumentTemplateStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED', 'DRAFT');

-- CreateEnum
CREATE TYPE "public"."StudentDocumentStatus" AS ENUM ('DRAFT', 'GENERATED', 'SIGNED', 'COMPLETED', 'ARCHIVED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "public"."DocumentType" AS ENUM ('AUSBILDUNGSVERTRAG', 'AGB', 'AUSBILDUNGSNACHWEIS', 'PRUEFUNGSANTRAG', 'DATENSCHUTZ', 'EINVERSTAENDNISERKLAERUNG', 'KOSTENVORANSCHLAG', 'RECHNUNG', 'BESCHEINIGUNG', 'SONSTIGES');

-- CreateEnum
CREATE TYPE "public"."DocumentPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateTable
CREATE TABLE "public"."Role" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),
    "description" TEXT,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Permission" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),
    "description" TEXT,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UserRole" (
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(36) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RolePermission" (
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(36) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."account_roles" (
    "account_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(36) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "account_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."users" (
    "id" TEXT NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25),
    "email" VARCHAR(50),
    "email_verified" TIMESTAMP(6),
    "password" VARCHAR(200),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "image_id" TEXT,
    "address" VARCHAR(100),
    "alt_email" VARCHAR(50),
    "alt_phone" VARCHAR(20),
    "bio" TEXT,
    "birthday" TIMESTAMP(6),
    "country" VARCHAR(100),
    "phone" VARCHAR(20),
    "salutation" VARCHAR(10),
    "city" VARCHAR(50),
    "postcode" VARCHAR(10),
    "updated_at" TIMESTAMP(3),
    "active_since" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "status" "public"."UserStatus" DEFAULT 'AKTIV',
    "temporary_password" VARCHAR(200),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."accounts" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'local',
    "provider_account_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(6),
    "email" VARCHAR(100) NOT NULL,
    "password" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "entity_type" "public"."EntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "email_verified_at" TIMESTAMP(6),
    "last_login_at" TIMESTAMP(6),
    "temporary_password" VARCHAR(200),
    "password_reset_token" VARCHAR(500),
    "password_reset_expires" TIMESTAMP(6),
    "userId" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."sessions" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "account_id" TEXT NOT NULL,
    "device_id" VARCHAR(255),
    "expires_at" TIMESTAMP(6) NOT NULL,
    "ip_address" VARCHAR(45),
    "is_revoked" BOOLEAN NOT NULL DEFAULT false,
    "token" VARCHAR(500) NOT NULL,
    "user_agent" VARCHAR(500),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."refresh_tokens" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "token" VARCHAR(1000) NOT NULL,
    "account_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "token_family" VARCHAR(100) NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "is_revoked" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."device_sessions" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "account_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "last_login_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."login_logs" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "account_id" TEXT NOT NULL,
    "ip_address" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "login_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."audit_logs" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "action" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "account_id" TEXT NOT NULL,
    "entity" VARCHAR(100),
    "entity_id" TEXT,
    "ip_address" VARCHAR(45),
    "new_values" JSONB,
    "old_values" JSONB,
    "user_agent" VARCHAR(500),

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."verification_tokens" (
    "id" TEXT NOT NULL,
    "identifier" VARCHAR(50) NOT NULL,
    "token" VARCHAR(200) NOT NULL,
    "expires" TIMESTAMP(6) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "user_id" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DrivingInstructor" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25),
    "gender" VARCHAR(15) NOT NULL,
    "birthday" VARCHAR(10) NOT NULL,
    "email" VARCHAR(50) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "address" VARCHAR(80),
    "city" VARCHAR(30),
    "postcode" VARCHAR(10),
    "training_classes" TEXT[],
    "active_since" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "active_till" TIMESTAMP(3),
    "also_active_at" VARCHAR(50),
    "password" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "status" VARCHAR(10),
    "country" VARCHAR(50),
    "salutation" VARCHAR(10),
    "additional_info" VARCHAR(500),
    "image_id" TEXT,
    "branch_Id" TEXT,
    "user_id" VARCHAR(191),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "DrivingInstructor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Student" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(50) NOT NULL,
    "last_name" VARCHAR(50) NOT NULL,
    "middle_name" VARCHAR(50),
    "gender" VARCHAR(10) NOT NULL,
    "birthday" VARCHAR(50) NOT NULL,
    "email" VARCHAR(50) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "address" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "registered_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "salutation" VARCHAR(10),
    "issue_type" VARCHAR(30),
    "language" VARCHAR(50),
    "citizenship" VARCHAR(100),
    "visual_aid" BOOLEAN DEFAULT false,
    "deleted_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "application_date" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "extra_personal_info" VARCHAR(500),
    "extra_training_info" VARCHAR(500),
    "place_of_birth" VARCHAR(50),
    "return_number" VARCHAR(20),
    "test_center" VARCHAR(50),
    "title" VARCHAR(20),
    "balance" DECIMAL(65,2) DEFAULT 0.00,
    "country" VARCHAR(100),
    "expiration_date" TIMESTAMP(6),
    "total" DECIMAL(65,2) DEFAULT 0.00,
    "branch_id" TEXT,
    "registration_date" TIMESTAMP(6),
    "status" VARCHAR(20) DEFAULT 'Aktiv',
    "price_list_id" TEXT,
    "image_id" TEXT,
    "to_pay" DECIMAL(65,2) DEFAULT 0.00,
    "userId" VARCHAR(191),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Availability" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "day" "public"."Day" NOT NULL,
    "from_time" VARCHAR(10) NOT NULL,
    "till_time" VARCHAR(10) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "instructor_id" TEXT NOT NULL,
    "user_id" VARCHAR(191),
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TestPlanner" (
    "id" VARCHAR(20) NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "test_center_id" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "notes" VARCHAR(500),
    "date" VARCHAR(40) NOT NULL,
    "seats_available" INTEGER NOT NULL,
    "seats_booked" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(15) NOT NULL DEFAULT 'Geplant',
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "TestPlanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PriceList" (
    "name" VARCHAR(25) NOT NULL,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "is_standard" BOOLEAN DEFAULT false,
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "PriceList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PriceListItem" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "description" VARCHAR(200) NOT NULL,
    "main_class_price" DOUBLE PRECISION NOT NULL,
    "additional_class_price" DOUBLE PRECISION DEFAULT 0.00,
    "upgrade_price" DOUBLE PRECISION DEFAULT 0.00,
    "status" VARCHAR(15) DEFAULT 'Aktiv',
    "archived_at" TIMESTAMP(6),
    "deleted_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "price_list_id" TEXT NOT NULL,
    "tax_rate_id" TEXT NOT NULL,
    "entry_type_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "print_contract" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "PriceListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TaxRate" (
    "rate" DOUBLE PRECISION NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "applicable_rules" VARCHAR(255) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(6),
    "deleted_at" TIMESTAMP(6),
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PriceListEntryType" (
    "name" VARCHAR(255) NOT NULL,
    "description" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(6),
    "deleted_at" TIMESTAMP(6),
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "updated_at" TIMESTAMP(3),
    "category" "public"."PriceListEntryCategory" NOT NULL DEFAULT 'SONSTIGE',

    CONSTRAINT "PriceListEntryType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Vehicle" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "license_plate" VARCHAR(20) NOT NULL,
    "chassis_no" VARCHAR(50) NOT NULL,
    "transmission" VARCHAR(10) NOT NULL,
    "status" VARCHAR(30) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),
    "current_millage" VARCHAR(10),

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Branch" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "address" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "country" VARCHAR(30) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."File" (
    "id" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),
    "type" TEXT NOT NULL,
    "url" TEXT NOT NULL,

    CONSTRAINT "File_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."FeaturedImage" (
    "id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "FeaturedImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TrainingPayment" (
    "id" VARCHAR(50) NOT NULL,
    "subject" VARCHAR(25) NOT NULL,
    "price" DECIMAL(65,2) NOT NULL,
    "class_id" TEXT,
    "student_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "training_appointment_id" TEXT,
    "payment_type" "public"."PaymentType",
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "TrainingPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CreditTransaction" (
    "id" VARCHAR(50) NOT NULL,
    "student_id" TEXT,
    "amount" DECIMAL(65,2) NOT NULL,
    "type" "public"."CreditTransactionType" NOT NULL,
    "description" VARCHAR(200),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "appointment_id" TEXT,
    "payment_method_id" TEXT,
    "invoice_id" TEXT,
    "date" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),
    "benefactor_id" TEXT,

    CONSTRAINT "CreditTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TrainingAppointment" (
    "type" VARCHAR(50) NOT NULL,
    "price" DECIMAL(65,2),
    "instructor_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "student_id" TEXT NOT NULL,
    "archived_at" TIMESTAMP(6),
    "vehicle_id" TEXT,
    "notes" VARCHAR(500),
    "test_info_id" TEXT,
    "class_id" TEXT NOT NULL,
    "units" INTEGER,
    "end" TIMESTAMP(6) NOT NULL,
    "is_paid" BOOLEAN NOT NULL DEFAULT false,
    "start" TIMESTAMP(6) NOT NULL,
    "updated_at" TIMESTAMP(3),
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "payment_type" "public"."PaymentType",
    "product_id" TEXT,
    "payer_benefactor_id" TEXT,
    "payer_student_id" TEXT,
    "status" "public"."TrainingAppointmentStatus" NOT NULL DEFAULT 'PLANNED',
    "is_payment_refunded" BOOLEAN,
    "signature_id" TEXT,
    "instructor_notes" TEXT,
    "vehicle_mileage" VARCHAR(10),
    "signed_at" TIMESTAMP(3),
    "progress_counted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TrainingAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TrainingHours" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "mandatory_hours" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "mins_per_hour" INTEGER NOT NULL DEFAULT 0,
    "product_id" TEXT,

    CONSTRAINT "TrainingHours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TrainingProgress" (
    "id" TEXT NOT NULL,
    "mandatory_hours" INTEGER NOT NULL,
    "completed_hours" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "student_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "training_hour_id" TEXT,

    CONSTRAINT "TrainingProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Tuv" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "description" VARCHAR(100),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "address" VARCHAR(80) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "country" VARCHAR(50) NOT NULL,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Tuv_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Class" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "description" VARCHAR(100),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "category" VARCHAR(25) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TrainingCourse" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(2000),
    "start_date" TIMESTAMP(6) NOT NULL,
    "end_date" TIMESTAMP(6) NOT NULL,
    "max_participants" INTEGER NOT NULL,
    "bookable_online" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "overbooking" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(10) NOT NULL DEFAULT 'Demnächst',
    "branch_id" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Lesson" (
    "id" VARCHAR(36) NOT NULL,
    "training_course_id" TEXT NOT NULL,
    "description" VARCHAR(2000),
    "start" TIMESTAMP(6) NOT NULL,
    "end" TIMESTAMP(6) NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "status" "public"."LessonStatus" NOT NULL DEFAULT 'GEPLANT',
    "prev_end" TIMESTAMP(6),
    "prev_start" TIMESTAMP(6),

    CONSTRAINT "Lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Chapter" (
    "id" VARCHAR(36) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "class_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "Chapter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."LessonAttendance" (
    "id" VARCHAR(36) NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "status" "public"."LessonStatus" NOT NULL DEFAULT 'GEPLANT',
    "signature" VARCHAR(255),
    "signed_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "LessonAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StudentPaymentMethod" (
    "id" VARCHAR(50) NOT NULL,
    "name" VARCHAR(25) NOT NULL,
    "description" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "StudentPaymentMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Benefactor" (
    "id" VARCHAR(50) NOT NULL,
    "address" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(50) NOT NULL,
    "info" VARCHAR(200),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "additional_address" VARCHAR(80),
    "balance" DECIMAL(65,2) NOT NULL DEFAULT 0.00,
    "branch_id" TEXT NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "payment_method_id" TEXT NOT NULL,
    "telephone_office" VARCHAR(20),
    "status" VARCHAR(20) NOT NULL DEFAULT 'Aktiv',
    "paid" DECIMAL(65,2) DEFAULT 0.00,
    "total" DECIMAL(65,2) DEFAULT 0.00,
    "updated_at" TIMESTAMP(3),
    "to_pay" DECIMAL(65,2) DEFAULT 0.00,

    CONSTRAINT "Benefactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Order" (
    "id" VARCHAR(20) NOT NULL,
    "order_number" VARCHAR(10) NOT NULL,
    "total_price" DECIMAL(65,2) NOT NULL,
    "order_date" TIMESTAMP(6) NOT NULL,
    "shipping_info" VARCHAR(100) NOT NULL,
    "payment_info" VARCHAR(100) NOT NULL,
    "status" BOOLEAN NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "student_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Ticket" (
    "id" VARCHAR(10) NOT NULL,
    "valid" BOOLEAN NOT NULL DEFAULT true,
    "student_id" TEXT NOT NULL,
    "units" INTEGER NOT NULL,
    "price" DECIMAL(65,2) NOT NULL,
    "drive_type" VARCHAR(20) NOT NULL,
    "comment" VARCHAR(200),
    "payment_method" VARCHAR(20) NOT NULL,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "order_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TrainingInvoice" (
    "id" TEXT NOT NULL,
    "issue_date" TIMESTAMP(6) NOT NULL,
    "due_date" TIMESTAMP(6) NOT NULL,
    "student_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "status" "public"."InvoiceStatus" NOT NULL,
    "payment_type" "public"."PaymentType" NOT NULL,
    "note" VARCHAR(1000),
    "archived_at" TIMESTAMP(6),
    "invoice_number" SERIAL NOT NULL,
    "updated_at" TIMESTAMP(3),
    "benefactor_id" TEXT,
    "file_id" TEXT,

    CONSTRAINT "TrainingInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Theme" (
    "id" VARCHAR(20) NOT NULL,
    "user_id" TEXT NOT NULL,
    "color_scheme" VARCHAR(10) NOT NULL DEFAULT 'light',
    "layout_style" VARCHAR(10) NOT NULL DEFAULT 'beryllium',
    "color_palette" VARCHAR(10) NOT NULL DEFAULT 'blue',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Theme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DocumentTemplate" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" VARCHAR(500),
    "document_type" "public"."DocumentType" NOT NULL,
    "template_content" TEXT NOT NULL,
    "template_variables" JSONB,
    "version" VARCHAR(20) NOT NULL,
    "status" "public"."DocumentTemplateStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "legal_basis" VARCHAR(500),
    "retention_period_days" INTEGER,
    "auto_generate" BOOLEAN NOT NULL DEFAULT false,
    "requires_signature" BOOLEAN NOT NULL DEFAULT false,
    "priority" "public"."DocumentPriority" NOT NULL DEFAULT 'MEDIUM',
    "created_by" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "branch_id" TEXT,
    "applicable_classes" TEXT[],

    CONSTRAINT "DocumentTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DocumentTemplateVersion" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "version" VARCHAR(20) NOT NULL,
    "template_content" TEXT NOT NULL,
    "template_variables" JSONB,
    "change_notes" VARCHAR(1000),
    "created_by" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DocumentTemplateVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StudentDocument" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "document_name" VARCHAR(200) NOT NULL,
    "document_type" "public"."DocumentType" NOT NULL,
    "status" "public"."StudentDocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "generated_content" TEXT,
    "pdf_file_id" TEXT,
    "variables_data" JSONB,
    "generated_at" TIMESTAMP(6),
    "signed_at" TIMESTAMP(6),
    "signature_file_id" TEXT,
    "expires_at" TIMESTAMP(6),
    "notes" VARCHAR(1000),
    "created_by" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "compliance_checked_at" TIMESTAMP(6),
    "compliance_checked_by" TEXT,
    "gdpr_consent_given" BOOLEAN NOT NULL DEFAULT false,
    "gdpr_consent_at" TIMESTAMP(6),
    "version_used" VARCHAR(20),

    CONSTRAINT "StudentDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DocumentAuditLog" (
    "id" TEXT NOT NULL,
    "student_document_id" TEXT NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "old_status" "public"."StudentDocumentStatus",
    "new_status" "public"."StudentDocumentStatus",
    "changes" JSONB,
    "performed_by" TEXT,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DocumentCategory" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "color_code" VARCHAR(7),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "DocumentCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."new_audit_logs" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "entity" VARCHAR(100),
    "entity_id" TEXT,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "new_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."new_device_sessions" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "last_login_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "new_device_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."new_login_logs" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "ip_address" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "login_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "new_login_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."new_sessions" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "token" VARCHAR(500) NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "device_id" VARCHAR(255),
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "new_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."_DrivingInstructorToStudent" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_DrivingInstructorToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_DrivingInstructorToVehicle" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_DrivingInstructorToVehicle_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_StudentToStudentPaymentMethod" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentToStudentPaymentMethod_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_StudentToTestPlanner" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(20) NOT NULL,

    CONSTRAINT "_StudentToTestPlanner_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_StudentToTrainingCourse" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(36) NOT NULL,

    CONSTRAINT "_StudentToTrainingCourse_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_StudentToTuv" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentToTuv_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_ClassToDrivingInstructor" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_ClassToDrivingInstructor_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_ClassToStudent" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_ClassToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_ClassToTestPlanner" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(20) NOT NULL,

    CONSTRAINT "_ClassToTestPlanner_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_ClassToTrainingCourse" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(36) NOT NULL,

    CONSTRAINT "_ClassToTrainingCourse_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_ClassToVehicle" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_ClassToVehicle_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_LessonToStudent" (
    "A" VARCHAR(36) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_LessonToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_LessonToChapter" (
    "A" VARCHAR(36) NOT NULL,
    "B" VARCHAR(36) NOT NULL,

    CONSTRAINT "_LessonToChapter_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_StudentPaymentMethodToTrainingPayment" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentPaymentMethodToTrainingPayment_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_BenefactorToStudent" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_BenefactorToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "public"."_InvoiceToOrder" (
    "A" VARCHAR(20) NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_InvoiceToOrder_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "public"."Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_name_key" ON "public"."Permission"("name");

-- CreateIndex
CREATE UNIQUE INDEX "account_roles_account_id_role_id_key" ON "public"."account_roles"("account_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "public"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_alt_email_key" ON "public"."users"("alt_email");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_email_key" ON "public"."accounts"("email");

-- CreateIndex
CREATE INDEX "accounts_email_is_active_idx" ON "public"."accounts"("email", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_entity_type_entity_id_key" ON "public"."accounts"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "public"."sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_account_id_expires_at_idx" ON "public"."sessions"("account_id", "expires_at");

-- CreateIndex
CREATE INDEX "sessions_account_id_is_revoked_idx" ON "public"."sessions"("account_id", "is_revoked");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_key" ON "public"."refresh_tokens"("token");

-- CreateIndex
CREATE INDEX "refresh_tokens_account_id_token_family_idx" ON "public"."refresh_tokens"("account_id", "token_family");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_is_revoked_idx" ON "public"."refresh_tokens"("session_id", "is_revoked");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_is_revoked_idx" ON "public"."refresh_tokens"("expires_at", "is_revoked");

-- CreateIndex
CREATE INDEX "device_sessions_account_id_last_login_at_idx" ON "public"."device_sessions"("account_id", "last_login_at");

-- CreateIndex
CREATE UNIQUE INDEX "device_sessions_account_id_device_id_key" ON "public"."device_sessions"("account_id", "device_id");

-- CreateIndex
CREATE INDEX "login_logs_account_id_login_at_idx" ON "public"."login_logs"("account_id", "login_at");

-- CreateIndex
CREATE INDEX "audit_logs_account_id_created_at_idx" ON "public"."audit_logs"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entity_id_idx" ON "public"."audit_logs"("entity", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "public"."verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "public"."verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "DrivingInstructor_email_key" ON "public"."DrivingInstructor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DrivingInstructor_user_id_key" ON "public"."DrivingInstructor"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Student_email_key" ON "public"."Student"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Student_userId_key" ON "public"."Student"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PriceList_new_id_key" ON "public"."PriceList"("id");

-- CreateIndex
CREATE INDEX "PriceListItem_price_list_id_idx" ON "public"."PriceListItem"("price_list_id");

-- CreateIndex
CREATE INDEX "PriceListItem_tax_rate_id_idx" ON "public"."PriceListItem"("tax_rate_id");

-- CreateIndex
CREATE INDEX "PriceListItem_entry_type_id_idx" ON "public"."PriceListItem"("entry_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRate_new_id_key" ON "public"."TaxRate"("id");

-- CreateIndex
CREATE UNIQUE INDEX "PriceListEntryType_name_key" ON "public"."PriceListEntryType"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PriceListEntryType_new_id_key" ON "public"."PriceListEntryType"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_name_key" ON "public"."Vehicle"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_license_plate_key" ON "public"."Vehicle"("license_plate");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_name_key" ON "public"."Branch"("name");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingAppointment_new_id_key" ON "public"."TrainingAppointment"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Tuv_name_key" ON "public"."Tuv"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Class_name_key" ON "public"."Class"("name");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPaymentMethod_name_key" ON "public"."StudentPaymentMethod"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Benefactor_email_key" ON "public"."Benefactor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Order_order_number_key" ON "public"."Order"("order_number");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingInvoice_invoice_number_key" ON "public"."TrainingInvoice"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "Theme_user_id_key" ON "public"."Theme"("user_id");

-- CreateIndex
CREATE INDEX "DocumentTemplate_document_type_status_idx" ON "public"."DocumentTemplate"("document_type", "status");

-- CreateIndex
CREATE INDEX "DocumentTemplate_branch_id_status_idx" ON "public"."DocumentTemplate"("branch_id", "status");

-- CreateIndex
CREATE INDEX "DocumentTemplate_is_required_auto_generate_idx" ON "public"."DocumentTemplate"("is_required", "auto_generate");

-- CreateIndex
CREATE INDEX "DocumentTemplateVersion_template_id_version_idx" ON "public"."DocumentTemplateVersion"("template_id", "version");

-- CreateIndex
CREATE INDEX "DocumentTemplateVersion_template_id_is_active_idx" ON "public"."DocumentTemplateVersion"("template_id", "is_active");

-- CreateIndex
CREATE INDEX "StudentDocument_student_id_document_type_idx" ON "public"."StudentDocument"("student_id", "document_type");

-- CreateIndex
CREATE INDEX "StudentDocument_template_id_status_idx" ON "public"."StudentDocument"("template_id", "status");

-- CreateIndex
CREATE INDEX "StudentDocument_status_expires_at_idx" ON "public"."StudentDocument"("status", "expires_at");

-- CreateIndex
CREATE INDEX "StudentDocument_created_at_document_type_idx" ON "public"."StudentDocument"("created_at", "document_type");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_student_document_id_created_at_idx" ON "public"."DocumentAuditLog"("student_document_id", "created_at");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_performed_by_created_at_idx" ON "public"."DocumentAuditLog"("performed_by", "created_at");

-- CreateIndex
CREATE INDEX "DocumentAuditLog_action_created_at_idx" ON "public"."DocumentAuditLog"("action", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentCategory_name_key" ON "public"."DocumentCategory"("name");

-- CreateIndex
CREATE INDEX "DocumentCategory_is_active_sort_order_idx" ON "public"."DocumentCategory"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "new_audit_logs_account_id_created_at_idx" ON "public"."new_audit_logs"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "new_audit_logs_entity_entity_id_idx" ON "public"."new_audit_logs"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "new_device_sessions_account_id_last_login_at_idx" ON "public"."new_device_sessions"("account_id", "last_login_at");

-- CreateIndex
CREATE UNIQUE INDEX "new_device_sessions_account_id_device_id_key" ON "public"."new_device_sessions"("account_id", "device_id");

-- CreateIndex
CREATE INDEX "new_login_logs_account_id_login_at_idx" ON "public"."new_login_logs"("account_id", "login_at");

-- CreateIndex
CREATE UNIQUE INDEX "new_sessions_token_key" ON "public"."new_sessions"("token");

-- CreateIndex
CREATE INDEX "new_sessions_account_id_expires_at_idx" ON "public"."new_sessions"("account_id", "expires_at");

-- CreateIndex
CREATE INDEX "_DrivingInstructorToStudent_B_index" ON "public"."_DrivingInstructorToStudent"("B");

-- CreateIndex
CREATE INDEX "_DrivingInstructorToVehicle_B_index" ON "public"."_DrivingInstructorToVehicle"("B");

-- CreateIndex
CREATE INDEX "_StudentToStudentPaymentMethod_B_index" ON "public"."_StudentToStudentPaymentMethod"("B");

-- CreateIndex
CREATE INDEX "_StudentToTestPlanner_B_index" ON "public"."_StudentToTestPlanner"("B");

-- CreateIndex
CREATE INDEX "_StudentToTrainingCourse_B_index" ON "public"."_StudentToTrainingCourse"("B");

-- CreateIndex
CREATE INDEX "_StudentToTuv_B_index" ON "public"."_StudentToTuv"("B");

-- CreateIndex
CREATE INDEX "_ClassToDrivingInstructor_B_index" ON "public"."_ClassToDrivingInstructor"("B");

-- CreateIndex
CREATE INDEX "_ClassToStudent_B_index" ON "public"."_ClassToStudent"("B");

-- CreateIndex
CREATE INDEX "_ClassToTestPlanner_B_index" ON "public"."_ClassToTestPlanner"("B");

-- CreateIndex
CREATE INDEX "_ClassToTrainingCourse_B_index" ON "public"."_ClassToTrainingCourse"("B");

-- CreateIndex
CREATE INDEX "_ClassToVehicle_B_index" ON "public"."_ClassToVehicle"("B");

-- CreateIndex
CREATE INDEX "_LessonToStudent_B_index" ON "public"."_LessonToStudent"("B");

-- CreateIndex
CREATE INDEX "_LessonToChapter_B_index" ON "public"."_LessonToChapter"("B");

-- CreateIndex
CREATE INDEX "_StudentPaymentMethodToTrainingPayment_B_index" ON "public"."_StudentPaymentMethodToTrainingPayment"("B");

-- CreateIndex
CREATE INDEX "_BenefactorToStudent_B_index" ON "public"."_BenefactorToStudent"("B");

-- CreateIndex
CREATE INDEX "_InvoiceToOrder_B_index" ON "public"."_InvoiceToOrder"("B");

-- AddForeignKey
ALTER TABLE "public"."UserRole" ADD CONSTRAINT "UserRole_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserRole" ADD CONSTRAINT "UserRole_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RolePermission" ADD CONSTRAINT "RolePermission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "public"."Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RolePermission" ADD CONSTRAINT "RolePermission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."account_roles" ADD CONSTRAINT "account_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."users" ADD CONSTRAINT "users_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."accounts" ADD CONSTRAINT "accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sessions" ADD CONSTRAINT "sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."device_sessions" ADD CONSTRAINT "device_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."login_logs" ADD CONSTRAINT "login_logs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."verification_tokens" ADD CONSTRAINT "verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_branch_Id_fkey" FOREIGN KEY ("branch_Id") REFERENCES "public"."Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Student" ADD CONSTRAINT "Student_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Student" ADD CONSTRAINT "Student_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."Student" ADD CONSTRAINT "Student_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "public"."PriceList"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."Student" ADD CONSTRAINT "Student_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Availability" ADD CONSTRAINT "Availability_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "public"."DrivingInstructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Availability" ADD CONSTRAINT "Availability_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TestPlanner" ADD CONSTRAINT "TestPlanner_test_center_id_fkey" FOREIGN KEY ("test_center_id") REFERENCES "public"."Tuv"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PriceListItem" ADD CONSTRAINT "PriceListItem_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PriceListItem" ADD CONSTRAINT "PriceListItem_entry_type_id_fkey" FOREIGN KEY ("entry_type_id") REFERENCES "public"."PriceListEntryType"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."PriceListItem" ADD CONSTRAINT "PriceListItem_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "public"."PriceList"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."PriceListItem" ADD CONSTRAINT "PriceListItem_tax_rate_id_fkey" FOREIGN KEY ("tax_rate_id") REFERENCES "public"."TaxRate"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."FeaturedImage" ADD CONSTRAINT "FeaturedImage_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "public"."File"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingPayment" ADD CONSTRAINT "TrainingPayment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingPayment" ADD CONSTRAINT "TrainingPayment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingPayment" ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY ("training_appointment_id") REFERENCES "public"."TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "public"."CreditTransaction" ADD CONSTRAINT "CreditTransaction_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "public"."TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CreditTransaction" ADD CONSTRAINT "CreditTransaction_benefactor_id_fkey" FOREIGN KEY ("benefactor_id") REFERENCES "public"."Benefactor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CreditTransaction" ADD CONSTRAINT "CreditTransaction_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "public"."TrainingInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CreditTransaction" ADD CONSTRAINT "CreditTransaction_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "public"."StudentPaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CreditTransaction" ADD CONSTRAINT "CreditTransaction_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "public"."DrivingInstructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_payer_benefactor_id_fkey" FOREIGN KEY ("payer_benefactor_id") REFERENCES "public"."Benefactor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_payer_student_id_fkey" FOREIGN KEY ("payer_student_id") REFERENCES "public"."Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."PriceListEntryType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_signature_id_fkey" FOREIGN KEY ("signature_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_test_info_id_fkey" FOREIGN KEY ("test_info_id") REFERENCES "public"."TestPlanner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "public"."Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingHours" ADD CONSTRAINT "TrainingHours_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingHours" ADD CONSTRAINT "TrainingHours_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."PriceListEntryType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingProgress" ADD CONSTRAINT "TrainingProgress_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingProgress" ADD CONSTRAINT "TrainingProgress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingProgress" ADD CONSTRAINT "TrainingProgress_training_hour_id_fkey" FOREIGN KEY ("training_hour_id") REFERENCES "public"."TrainingHours"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingCourse" ADD CONSTRAINT "TrainingCourse_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Lesson" ADD CONSTRAINT "Lesson_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "public"."DrivingInstructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Lesson" ADD CONSTRAINT "Lesson_training_course_id_fkey" FOREIGN KEY ("training_course_id") REFERENCES "public"."TrainingCourse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Chapter" ADD CONSTRAINT "Chapter_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LessonAttendance" ADD CONSTRAINT "LessonAttendance_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "public"."Lesson"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LessonAttendance" ADD CONSTRAINT "LessonAttendance_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Benefactor" ADD CONSTRAINT "Benefactor_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Benefactor" ADD CONSTRAINT "Benefactor_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "public"."StudentPaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Order" ADD CONSTRAINT "Order_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Ticket" ADD CONSTRAINT "Ticket_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Ticket" ADD CONSTRAINT "Ticket_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_benefactor_id_fkey" FOREIGN KEY ("benefactor_id") REFERENCES "public"."Benefactor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Theme" ADD CONSTRAINT "Theme_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DocumentTemplate" ADD CONSTRAINT "DocumentTemplate_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "public"."Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DocumentTemplateVersion" ADD CONSTRAINT "DocumentTemplateVersion_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "public"."DocumentTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StudentDocument" ADD CONSTRAINT "StudentDocument_pdf_file_id_fkey" FOREIGN KEY ("pdf_file_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StudentDocument" ADD CONSTRAINT "StudentDocument_signature_file_id_fkey" FOREIGN KEY ("signature_file_id") REFERENCES "public"."File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StudentDocument" ADD CONSTRAINT "StudentDocument_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StudentDocument" ADD CONSTRAINT "StudentDocument_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "public"."DocumentTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DocumentAuditLog" ADD CONSTRAINT "DocumentAuditLog_student_document_id_fkey" FOREIGN KEY ("student_document_id") REFERENCES "public"."StudentDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."new_audit_logs" ADD CONSTRAINT "new_audit_logs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."new_device_sessions" ADD CONSTRAINT "new_device_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."new_login_logs" ADD CONSTRAINT "new_login_logs_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."new_sessions" ADD CONSTRAINT "new_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."TestPlanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Tuv"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToTestPlanner" ADD CONSTRAINT "_ClassToTestPlanner_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToTestPlanner" ADD CONSTRAINT "_ClassToTestPlanner_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."TestPlanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_LessonToStudent" ADD CONSTRAINT "_LessonToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_LessonToStudent" ADD CONSTRAINT "_LessonToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_LessonToChapter" ADD CONSTRAINT "_LessonToChapter_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_LessonToChapter" ADD CONSTRAINT "_LessonToChapter_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."TrainingPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Benefactor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."TrainingInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

