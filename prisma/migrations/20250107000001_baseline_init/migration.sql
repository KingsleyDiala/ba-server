-- CreateEnum
CREATE TYPE "Day" AS ENUM ('Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "TrainingAppointmentStatus" AS ENUM ('PLANNED', 'COMPLETED', 'CANCELLED', 'PENDING', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "Action" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateEnum
CREATE TYPE "LessonStatus" AS ENUM ('GEPLANT', 'ABGESCHLOSSEN', 'VERPASST', 'ABGESAGT', 'VERSCHOBEN', 'ARCHIVIERT');

-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('CREDIT', 'STANDARD');

-- CreateEnum
CREATE TYPE "CreditTransactionType" AS ENUM ('TOP_UP', 'DEDUCTION', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('AKTIV', 'DEAKTIVIERT', 'AUSSTEHEND');

-- CreateEnum
CREATE TYPE "PriceListEntryCategory" AS ENUM ('THEORIE', 'PRAXIS', 'SONDERFAHRT', 'GEBÜHR', 'VERMISST', 'MATERIAL', 'SONSTIGE', 'PRÜFUNG');

-- CreateEnum
CREATE TYPE "EntityType" AS ENUM ('USER', 'STUDENT', 'INSTRUCTOR');

-- CreateTable
CREATE TABLE "Role" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(20) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(20) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_roles" (
    "account_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(20) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "account_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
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
    "status" "UserStatus" DEFAULT 'AKTIV',
    "temporary_password" VARCHAR(200),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),
    "email" VARCHAR(100) NOT NULL DEFAULT 'placeholder@example.com',
    "password" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "entity_type" "EntityType" NOT NULL DEFAULT 'USER',
    "entity_id" TEXT NOT NULL DEFAULT 'unknown',

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3),
    "account_id" TEXT,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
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
CREATE TABLE "DrivingInstructor" (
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
CREATE TABLE "Student" (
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
CREATE TABLE "Availability" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "day" "Day" NOT NULL,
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
CREATE TABLE "TestPlanner" (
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
CREATE TABLE "PriceList" (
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
CREATE TABLE "PriceListItem" (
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
CREATE TABLE "TaxRate" (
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
CREATE TABLE "PriceListEntryType" (
    "name" VARCHAR(255) NOT NULL,
    "description" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archived_at" TIMESTAMP(6),
    "deleted_at" TIMESTAMP(6),
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "updated_at" TIMESTAMP(3),
    "category" "PriceListEntryCategory" NOT NULL DEFAULT 'SONSTIGE',

    CONSTRAINT "PriceListEntryType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vehicle" (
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
CREATE TABLE "Branch" (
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
CREATE TABLE "File" (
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
CREATE TABLE "FeaturedImage" (
    "id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "FeaturedImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingPayment" (
    "id" VARCHAR(50) NOT NULL,
    "subject" VARCHAR(25) NOT NULL,
    "price" DECIMAL(65,2) NOT NULL,
    "class_id" TEXT,
    "student_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "training_appointment_id" TEXT,
    "payment_type" "PaymentType",
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "TrainingPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditTransaction" (
    "id" VARCHAR(50) NOT NULL,
    "student_id" TEXT,
    "amount" DECIMAL(65,2) NOT NULL,
    "type" "CreditTransactionType" NOT NULL,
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
CREATE TABLE "TrainingAppointment" (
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
    "payment_type" "PaymentType",
    "product_id" TEXT,
    "payer_benefactor_id" TEXT,
    "payer_student_id" TEXT,
    "status" "TrainingAppointmentStatus" NOT NULL DEFAULT 'PLANNED',
    "is_payment_refunded" BOOLEAN,
    "signature_id" TEXT,
    "instructor_notes" TEXT,
    "vehicle_mileage" VARCHAR(10),
    "signed_at" TIMESTAMP(3),
    "progress_counted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TrainingAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingHours" (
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
CREATE TABLE "TrainingProgress" (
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
CREATE TABLE "Tuv" (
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
CREATE TABLE "Class" (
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
CREATE TABLE "TrainingCourse" (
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
CREATE TABLE "Lesson" (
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
    "status" "LessonStatus" NOT NULL DEFAULT 'GEPLANT',
    "prev_end" TIMESTAMP(6),
    "prev_start" TIMESTAMP(6),

    CONSTRAINT "Lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Chapter" (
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
CREATE TABLE "LessonAttendance" (
    "id" VARCHAR(36) NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "status" "LessonStatus" NOT NULL DEFAULT 'GEPLANT',
    "signature" VARCHAR(255),
    "signed_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "LessonAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPaymentMethod" (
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
CREATE TABLE "Benefactor" (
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
CREATE TABLE "Order" (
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
CREATE TABLE "Ticket" (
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
CREATE TABLE "TrainingInvoice" (
    "id" TEXT NOT NULL,
    "issue_date" TIMESTAMP(6) NOT NULL,
    "due_date" TIMESTAMP(6) NOT NULL,
    "student_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "status" "InvoiceStatus" NOT NULL,
    "payment_type" "PaymentType" NOT NULL,
    "note" VARCHAR(1000),
    "archived_at" TIMESTAMP(6),
    "invoice_number" SERIAL NOT NULL,
    "updated_at" TIMESTAMP(3),
    "benefactor_id" TEXT,
    "file_id" TEXT,

    CONSTRAINT "TrainingInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Theme" (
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
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "user_id" VARCHAR(50) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "model" VARCHAR(50) NOT NULL,
    "record_id" VARCHAR(50) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "account_id" VARCHAR(50),

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceSession" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "last_login_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "account_id" TEXT,

    CONSTRAINT "DeviceSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginLog" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "ip_address" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "city" TEXT,
    "country" TEXT,
    "login_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "account_id" TEXT,

    CONSTRAINT "LoginLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_DrivingInstructorToStudent" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_DrivingInstructorToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_DrivingInstructorToVehicle" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_DrivingInstructorToVehicle_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StudentToStudentPaymentMethod" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentToStudentPaymentMethod_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StudentToTestPlanner" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(20) NOT NULL,

    CONSTRAINT "_StudentToTestPlanner_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StudentToTrainingCourse" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(36) NOT NULL,

    CONSTRAINT "_StudentToTrainingCourse_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StudentToTuv" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentToTuv_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ClassToDrivingInstructor" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_ClassToDrivingInstructor_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ClassToStudent" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_ClassToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ClassToTestPlanner" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(20) NOT NULL,

    CONSTRAINT "_ClassToTestPlanner_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ClassToTrainingCourse" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(36) NOT NULL,

    CONSTRAINT "_ClassToTrainingCourse_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ClassToVehicle" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_ClassToVehicle_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_LessonToStudent" (
    "A" VARCHAR(36) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_LessonToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_LessonToChapter" (
    "A" VARCHAR(36) NOT NULL,
    "B" VARCHAR(36) NOT NULL,

    CONSTRAINT "_LessonToChapter_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StudentPaymentMethodToTrainingPayment" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentPaymentMethodToTrainingPayment_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_BenefactorToStudent" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_BenefactorToStudent_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_InvoiceToOrder" (
    "A" VARCHAR(20) NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_InvoiceToOrder_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_name_key" ON "Permission"("name");

-- CreateIndex
CREATE UNIQUE INDEX "account_roles_account_id_role_id_key" ON "account_roles"("account_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_alt_email_key" ON "users"("alt_email");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");

-- CreateIndex
CREATE INDEX "accounts_email_is_active_idx" ON "accounts"("email", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_provider_account_id_key" ON "accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_entity_type_entity_id_key" ON "accounts"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_session_token_key" ON "sessions"("session_token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "DrivingInstructor_email_key" ON "DrivingInstructor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DrivingInstructor_user_id_key" ON "DrivingInstructor"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Student_email_key" ON "Student"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Student_userId_key" ON "Student"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PriceList_new_id_key" ON "PriceList"("id");

-- CreateIndex
CREATE INDEX "PriceListItem_price_list_id_idx" ON "PriceListItem"("price_list_id");

-- CreateIndex
CREATE INDEX "PriceListItem_tax_rate_id_idx" ON "PriceListItem"("tax_rate_id");

-- CreateIndex
CREATE INDEX "PriceListItem_entry_type_id_idx" ON "PriceListItem"("entry_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "TaxRate_new_id_key" ON "TaxRate"("id");

-- CreateIndex
CREATE UNIQUE INDEX "PriceListEntryType_name_key" ON "PriceListEntryType"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PriceListEntryType_new_id_key" ON "PriceListEntryType"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_name_key" ON "Vehicle"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_license_plate_key" ON "Vehicle"("license_plate");

-- CreateIndex
CREATE UNIQUE INDEX "Branch_name_key" ON "Branch"("name");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingAppointment_new_id_key" ON "TrainingAppointment"("id");

-- CreateIndex
CREATE UNIQUE INDEX "Tuv_name_key" ON "Tuv"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Class_name_key" ON "Class"("name");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPaymentMethod_name_key" ON "StudentPaymentMethod"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Benefactor_email_key" ON "Benefactor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Order_order_number_key" ON "Order"("order_number");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingInvoice_invoice_number_key" ON "TrainingInvoice"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "Theme_user_id_key" ON "Theme"("user_id");

-- CreateIndex
CREATE INDEX "DeviceSession_user_id_last_login_at_idx" ON "DeviceSession"("user_id", "last_login_at");

-- CreateIndex
CREATE UNIQUE INDEX "DeviceSession_user_id_device_id_key" ON "DeviceSession"("user_id", "device_id");

-- CreateIndex
CREATE INDEX "LoginLog_user_id_login_at_idx" ON "LoginLog"("user_id", "login_at");

-- CreateIndex
CREATE INDEX "_DrivingInstructorToStudent_B_index" ON "_DrivingInstructorToStudent"("B");

-- CreateIndex
CREATE INDEX "_DrivingInstructorToVehicle_B_index" ON "_DrivingInstructorToVehicle"("B");

-- CreateIndex
CREATE INDEX "_StudentToStudentPaymentMethod_B_index" ON "_StudentToStudentPaymentMethod"("B");

-- CreateIndex
CREATE INDEX "_StudentToTestPlanner_B_index" ON "_StudentToTestPlanner"("B");

-- CreateIndex
CREATE INDEX "_StudentToTrainingCourse_B_index" ON "_StudentToTrainingCourse"("B");

-- CreateIndex
CREATE INDEX "_StudentToTuv_B_index" ON "_StudentToTuv"("B");

-- CreateIndex
CREATE INDEX "_ClassToDrivingInstructor_B_index" ON "_ClassToDrivingInstructor"("B");

-- CreateIndex
CREATE INDEX "_ClassToStudent_B_index" ON "_ClassToStudent"("B");

-- CreateIndex
CREATE INDEX "_ClassToTestPlanner_B_index" ON "_ClassToTestPlanner"("B");

-- CreateIndex
CREATE INDEX "_ClassToTrainingCourse_B_index" ON "_ClassToTrainingCourse"("B");

-- CreateIndex
CREATE INDEX "_ClassToVehicle_B_index" ON "_ClassToVehicle"("B");

-- CreateIndex
CREATE INDEX "_LessonToStudent_B_index" ON "_LessonToStudent"("B");

-- CreateIndex
CREATE INDEX "_LessonToChapter_B_index" ON "_LessonToChapter"("B");

-- CreateIndex
CREATE INDEX "_StudentPaymentMethodToTrainingPayment_B_index" ON "_StudentPaymentMethodToTrainingPayment"("B");

-- CreateIndex
CREATE INDEX "_BenefactorToStudent_B_index" ON "_BenefactorToStudent"("B");

-- CreateIndex
CREATE INDEX "_InvoiceToOrder_B_index" ON "_InvoiceToOrder"("B");

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_branch_Id_fkey" FOREIGN KEY ("branch_Id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "PriceList"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestPlanner" ADD CONSTRAINT "TestPlanner_test_center_id_fkey" FOREIGN KEY ("test_center_id") REFERENCES "Tuv"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_entry_type_id_fkey" FOREIGN KEY ("entry_type_id") REFERENCES "PriceListEntryType"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "PriceList"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PriceListItem" ADD CONSTRAINT "PriceListItem_tax_rate_id_fkey" FOREIGN KEY ("tax_rate_id") REFERENCES "TaxRate"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "FeaturedImage" ADD CONSTRAINT "FeaturedImage_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "File"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY ("training_appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_benefactor_id_fkey" FOREIGN KEY ("benefactor_id") REFERENCES "Benefactor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "TrainingInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "StudentPaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditTransaction" ADD CONSTRAINT "CreditTransaction_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_payer_benefactor_id_fkey" FOREIGN KEY ("payer_benefactor_id") REFERENCES "Benefactor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_payer_student_id_fkey" FOREIGN KEY ("payer_student_id") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PriceListEntryType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_signature_id_fkey" FOREIGN KEY ("signature_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_test_info_id_fkey" FOREIGN KEY ("test_info_id") REFERENCES "TestPlanner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingHours" ADD CONSTRAINT "TrainingHours_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingHours" ADD CONSTRAINT "TrainingHours_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PriceListEntryType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_training_hour_id_fkey" FOREIGN KEY ("training_hour_id") REFERENCES "TrainingHours"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingCourse" ADD CONSTRAINT "TrainingCourse_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_training_course_id_fkey" FOREIGN KEY ("training_course_id") REFERENCES "TrainingCourse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chapter" ADD CONSTRAINT "Chapter_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonAttendance" ADD CONSTRAINT "LessonAttendance_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "Lesson"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonAttendance" ADD CONSTRAINT "LessonAttendance_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefactor" ADD CONSTRAINT "Benefactor_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "StudentPaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_benefactor_id_fkey" FOREIGN KEY ("benefactor_id") REFERENCES "Benefactor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingInvoice" ADD CONSTRAINT "TrainingInvoice_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Theme" ADD CONSTRAINT "Theme_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToStudent" ADD CONSTRAINT "_DrivingInstructorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DrivingInstructorToVehicle" ADD CONSTRAINT "_DrivingInstructorToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToStudentPaymentMethod" ADD CONSTRAINT "_StudentToStudentPaymentMethod_B_fkey" FOREIGN KEY ("B") REFERENCES "StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTestPlanner" ADD CONSTRAINT "_StudentToTestPlanner_B_fkey" FOREIGN KEY ("B") REFERENCES "TestPlanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTrainingCourse" ADD CONSTRAINT "_StudentToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_A_fkey" FOREIGN KEY ("A") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentToTuv" ADD CONSTRAINT "_StudentToTuv_B_fkey" FOREIGN KEY ("B") REFERENCES "Tuv"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_B_fkey" FOREIGN KEY ("B") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTestPlanner" ADD CONSTRAINT "_ClassToTestPlanner_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTestPlanner" ADD CONSTRAINT "_ClassToTestPlanner_B_fkey" FOREIGN KEY ("B") REFERENCES "TestPlanner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LessonToStudent" ADD CONSTRAINT "_LessonToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LessonToStudent" ADD CONSTRAINT "_LessonToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LessonToChapter" ADD CONSTRAINT "_LessonToChapter_A_fkey" FOREIGN KEY ("A") REFERENCES "Chapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LessonToChapter" ADD CONSTRAINT "_LessonToChapter_B_fkey" FOREIGN KEY ("B") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_A_fkey" FOREIGN KEY ("A") REFERENCES "StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Benefactor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_A_fkey" FOREIGN KEY ("A") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

