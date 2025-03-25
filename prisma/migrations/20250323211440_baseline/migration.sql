-- CreateEnum
CREATE TYPE "Day" AS ENUM ('Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "TestStatus" AS ENUM ('SCHEDULED', 'PENDING', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "DrivingTrainingStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "Action" AS ENUM ('CREATE', 'UPDATE', 'DELETE');

-- CreateTable
CREATE TABLE "Role" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" VARCHAR(20) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserRole" (
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(20) NOT NULL,
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "deleted_at" TIMESTAMP(6),
    "id" VARCHAR(20) NOT NULL,
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25),
    "email" VARCHAR(50) NOT NULL,
    "password" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" VARCHAR(20) NOT NULL,
    "user_id" VARCHAR(10) NOT NULL,
    "token" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "is_used" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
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

    CONSTRAINT "DrivingInstructor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Student" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(50) NOT NULL,
    "last_name" VARCHAR(50) NOT NULL,
    "middle_name" VARCHAR(50) NOT NULL,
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
    "paid" DECIMAL(65,2) DEFAULT 0.00,
    "country" VARCHAR(100),
    "expiration_date" TIMESTAMP(6),
    "total" DECIMAL(65,2) DEFAULT 0.00,
    "branch_id" TEXT,
    "registration_date" TIMESTAMP(6),
    "status" VARCHAR(20) DEFAULT 'Aktiv',
    "price_list_id" TEXT,
    "image_id" TEXT,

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
    "user_id" TEXT,
    "is_available" BOOLEAN NOT NULL DEFAULT true,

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
    "class_id" TEXT NOT NULL,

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

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Image" (
    "file_name" VARCHAR(255) NOT NULL,
    "file_type" VARCHAR(55) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "url" VARCHAR(255) NOT NULL,
    "app_url" VARCHAR(255),
    "file_hash" VARCHAR(255),
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),

    CONSTRAINT "Image_pkey" PRIMARY KEY ("id")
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

    CONSTRAINT "TrainingPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingAppointment" (
    "type" VARCHAR(25) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'ausstehend',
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
    "updated_at" TIMESTAMP(3) NOT NULL,
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),

    CONSTRAINT "TrainingAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingDetail" (
    "id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "type" VARCHAR(25) NOT NULL,
    "mandatory_hours" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(6),
    "mins_per_hour" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TrainingDetail_pkey" PRIMARY KEY ("id")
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

    CONSTRAINT "Class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingCourse" (
    "id" VARCHAR(10) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(1000),
    "start_date" TIMESTAMP(6) NOT NULL,
    "end_date" TIMESTAMP(6) NOT NULL,
    "max_participants" VARCHAR(10) NOT NULL,
    "bookable_online" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),
    "overbooking" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(10) NOT NULL DEFAULT 'Demnächst',

    CONSTRAINT "TrainingCourse_pkey" PRIMARY KEY ("id")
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

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" VARCHAR(20) NOT NULL,
    "invoice_number" VARCHAR(10) NOT NULL,
    "issue_date" TIMESTAMP(6) NOT NULL,
    "due_date" TIMESTAMP(6) NOT NULL,
    "student_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "status" "InvoiceStatus" NOT NULL,
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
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

    CONSTRAINT "Theme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" VARCHAR(20) NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "action" "Action" NOT NULL,
    "old_value" JSONB,
    "newValue" JSONB,
    "user_id" TEXT,
    "timestamp" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(6),
    "archived_at" TIMESTAMP(6),

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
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
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_StudentToTrainingCourse_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StudentToTuv" (
    "A" VARCHAR(10) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_StudentToTuv_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ImageToUser" (
    "A" TEXT NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_ImageToUser_AB_pkey" PRIMARY KEY ("A","B")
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
CREATE TABLE "_ClassToTrainingCourse" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(10) NOT NULL,

    CONSTRAINT "_ClassToTrainingCourse_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ClassToVehicle" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL,

    CONSTRAINT "_ClassToVehicle_AB_pkey" PRIMARY KEY ("A","B")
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
    "B" VARCHAR(20) NOT NULL,

    CONSTRAINT "_InvoiceToOrder_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_name_key" ON "Permission"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_token_key" ON "PasswordResetToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "DrivingInstructor_email_key" ON "DrivingInstructor"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Student_email_key" ON "Student"("email");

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
CREATE UNIQUE INDEX "Image_url_key" ON "Image"("url");

-- CreateIndex
CREATE UNIQUE INDEX "Image_app_url_key" ON "Image"("app_url");

-- CreateIndex
CREATE UNIQUE INDEX "Image_file_hash_key" ON "Image"("file_hash");

-- CreateIndex
CREATE UNIQUE INDEX "Image_new_id_key" ON "Image"("id");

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
CREATE UNIQUE INDEX "Invoice_invoice_number_key" ON "Invoice"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "Theme_user_id_key" ON "Theme"("user_id");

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
CREATE INDEX "_ImageToUser_B_index" ON "_ImageToUser"("B");

-- CreateIndex
CREATE INDEX "_ClassToDrivingInstructor_B_index" ON "_ClassToDrivingInstructor"("B");

-- CreateIndex
CREATE INDEX "_ClassToStudent_B_index" ON "_ClassToStudent"("B");

-- CreateIndex
CREATE INDEX "_ClassToTrainingCourse_B_index" ON "_ClassToTrainingCourse"("B");

-- CreateIndex
CREATE INDEX "_ClassToVehicle_B_index" ON "_ClassToVehicle"("B");

-- CreateIndex
CREATE INDEX "_StudentPaymentMethodToTrainingPayment_B_index" ON "_StudentPaymentMethodToTrainingPayment"("B");

-- CreateIndex
CREATE INDEX "_BenefactorToStudent_B_index" ON "_BenefactorToStudent"("B");

-- CreateIndex
CREATE INDEX "_InvoiceToOrder_B_index" ON "_InvoiceToOrder"("B");

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRole" ADD CONSTRAINT "UserRole_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "Permission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_branch_Id_fkey" FOREIGN KEY ("branch_Id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrivingInstructor" ADD CONSTRAINT "DrivingInstructor_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "Image"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "Image"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "PriceList"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Availability" ADD CONSTRAINT "Availability_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestPlanner" ADD CONSTRAINT "TestPlanner_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingPayment" ADD CONSTRAINT "TrainingPayment_training_appointment_id_fkey" FOREIGN KEY ("training_appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_test_info_id_fkey" FOREIGN KEY ("test_info_id") REFERENCES "TestPlanner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingAppointment" ADD CONSTRAINT "TrainingAppointment_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingDetail" ADD CONSTRAINT "TrainingDetail_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingProgress" ADD CONSTRAINT "TrainingProgress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Theme" ADD CONSTRAINT "Theme_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE "_ImageToUser" ADD CONSTRAINT "_ImageToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "Image"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ImageToUser" ADD CONSTRAINT "_ImageToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToDrivingInstructor" ADD CONSTRAINT "_ClassToDrivingInstructor_B_fkey" FOREIGN KEY ("B") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToStudent" ADD CONSTRAINT "_ClassToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToTrainingCourse" ADD CONSTRAINT "_ClassToTrainingCourse_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_A_fkey" FOREIGN KEY ("A") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ClassToVehicle" ADD CONSTRAINT "_ClassToVehicle_B_fkey" FOREIGN KEY ("B") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_A_fkey" FOREIGN KEY ("A") REFERENCES "StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_A_fkey" FOREIGN KEY ("A") REFERENCES "Benefactor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BenefactorToStudent" ADD CONSTRAINT "_BenefactorToStudent_B_fkey" FOREIGN KEY ("B") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_A_fkey" FOREIGN KEY ("A") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_InvoiceToOrder" ADD CONSTRAINT "_InvoiceToOrder_B_fkey" FOREIGN KEY ("B") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
