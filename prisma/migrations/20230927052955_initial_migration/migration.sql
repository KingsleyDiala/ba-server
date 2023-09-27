-- CreateTable
CREATE TABLE "User" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25),
    "role" INTEGER NOT NULL,
    "email" VARCHAR(50) NOT NULL,
    "password" VARCHAR(200) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Student" (
    "id" VARCHAR(10) NOT NULL,
    "first_name" VARCHAR(25) NOT NULL,
    "last_name" VARCHAR(25) NOT NULL,
    "middle_name" VARCHAR(25) NOT NULL,
    "gender" VARCHAR(10) NOT NULL,
    "birthday" VARCHAR(10) NOT NULL,
    "email" VARCHAR(40) NOT NULL,
    "telephone" VARCHAR(20) NOT NULL,
    "address" VARCHAR(80) NOT NULL,
    "city" VARCHAR(30) NOT NULL,
    "postcode" VARCHAR(10) NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" VARCHAR(10) NOT NULL,
    "student_id" TEXT NOT NULL,
    "units" INTEGER NOT NULL,
    "price" DECIMAL(65,30) NOT NULL,
    "drive_type" VARCHAR(20) NOT NULL,
    "comment" VARCHAR(200),
    "payment_method" VARCHAR(20) NOT NULL,
    "paid" BOOLEAN NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" SERIAL NOT NULL,
    "student_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" VARCHAR(10) NOT NULL,
    "student_id" TEXT NOT NULL,
    "order_id" INTEGER NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3),

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Theme" (
    "id" SERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "color_scheme" VARCHAR(10) NOT NULL DEFAULT 'light',
    "navigation_positon" VARCHAR(15) NOT NULL DEFAULT 'vertical',
    "semi_dark_header_sidebar" BOOLEAN NOT NULL DEFAULT false,
    "layout_style" VARCHAR(10) NOT NULL DEFAULT 'full',
    "navbar_type" VARCHAR(10) NOT NULL DEFAULT 'sticky',
    "router_transtion" VARCHAR(20) NOT NULL DEFAULT 'none',

    CONSTRAINT "Theme_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Student_email_key" ON "Student"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Order_ticket_id_key" ON "Order"("ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_student_id_key" ON "Invoice"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_order_id_key" ON "Invoice"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "Theme_user_id_key" ON "Theme"("user_id");

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Theme" ADD CONSTRAINT "Theme_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
