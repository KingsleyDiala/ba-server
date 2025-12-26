-- CreateEnum
CREATE TYPE "BookingRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CancellationRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AvailabilityOverrideType" AS ENUM ('BLOCK', 'ADDITION');

-- CreateTable
CREATE TABLE "instructor_booking_settings" (
    "id" VARCHAR(36) NOT NULL,
    "instructor_id" VARCHAR(10) NOT NULL,
    "auto_approve" BOOLEAN NOT NULL DEFAULT false,
    "request_expiry_hours" INTEGER NOT NULL DEFAULT 24,
    "booking_window_days" INTEGER NOT NULL DEFAULT 14,
    "min_notice_hours" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "instructor_booking_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability_overrides" (
    "id" VARCHAR(36) NOT NULL,
    "instructor_id" VARCHAR(10) NOT NULL,
    "date" DATE NOT NULL,
    "type" "AvailabilityOverrideType" NOT NULL,
    "from_time" VARCHAR(10),
    "till_time" VARCHAR(10),
    "reason" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "availability_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_requests" (
    "id" VARCHAR(36) NOT NULL,
    "student_id" VARCHAR(10) NOT NULL,
    "instructor_id" VARCHAR(10) NOT NULL,
    "class_id" VARCHAR(50) NOT NULL,
    "product_id" TEXT,
    "lesson_type" VARCHAR(50) NOT NULL,
    "requested_start" TIMESTAMP(6) NOT NULL,
    "requested_end" TIMESTAMP(6) NOT NULL,
    "pickup_location" VARCHAR(200),
    "notes" VARCHAR(500),
    "status" "BookingRequestStatus" NOT NULL DEFAULT 'PENDING',
    "price" DECIMAL(10,2) NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "approved_start" TIMESTAMP(6),
    "approved_end" TIMESTAMP(6),
    "approved_lesson_type" VARCHAR(50),
    "vehicle_id" VARCHAR(50),
    "instructor_notes" VARCHAR(500),
    "rejection_reason" VARCHAR(500),
    "responded_at" TIMESTAMP(6),
    "appointment_id" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "booking_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellation_requests" (
    "id" VARCHAR(36) NOT NULL,
    "appointment_id" TEXT NOT NULL,
    "requested_by_id" VARCHAR(36) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "CancellationRequestStatus" NOT NULL DEFAULT 'PENDING',
    "instructor_response" VARCHAR(500),
    "refund_granted" BOOLEAN,
    "responded_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL,
    "deleted_at" TIMESTAMP(6),

    CONSTRAINT "cancellation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instructor_booking_settings_instructor_id_key" ON "instructor_booking_settings"("instructor_id");

-- CreateIndex
CREATE INDEX "instructor_booking_settings_instructor_id_idx" ON "instructor_booking_settings"("instructor_id");

-- CreateIndex
CREATE INDEX "availability_overrides_instructor_id_date_idx" ON "availability_overrides"("instructor_id", "date");

-- CreateIndex
CREATE INDEX "availability_overrides_date_type_idx" ON "availability_overrides"("date", "type");

-- CreateIndex
CREATE UNIQUE INDEX "booking_requests_appointment_id_key" ON "booking_requests"("appointment_id");

-- CreateIndex
CREATE INDEX "booking_requests_student_id_status_idx" ON "booking_requests"("student_id", "status");

-- CreateIndex
CREATE INDEX "booking_requests_instructor_id_status_idx" ON "booking_requests"("instructor_id", "status");

-- CreateIndex
CREATE INDEX "booking_requests_status_expires_at_idx" ON "booking_requests"("status", "expires_at");

-- CreateIndex
CREATE INDEX "booking_requests_created_at_idx" ON "booking_requests"("created_at");

-- CreateIndex
CREATE INDEX "cancellation_requests_appointment_id_idx" ON "cancellation_requests"("appointment_id");

-- CreateIndex
CREATE INDEX "cancellation_requests_requested_by_id_idx" ON "cancellation_requests"("requested_by_id");

-- CreateIndex
CREATE INDEX "cancellation_requests_status_idx" ON "cancellation_requests"("status");

-- AddForeignKey
ALTER TABLE "instructor_booking_settings" ADD CONSTRAINT "instructor_booking_settings_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability_overrides" ADD CONSTRAINT "availability_overrides_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_instructor_id_fkey" FOREIGN KEY ("instructor_id") REFERENCES "DrivingInstructor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "PriceListEntryType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "TrainingAppointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
