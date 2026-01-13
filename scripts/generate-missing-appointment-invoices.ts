/**
 * Script to generate invoices for appointments that don't have them
 *
 * This script finds all appointments that:
 * 1. Have a price > 0
 * 2. Are not cancelled or deleted
 * 3. Don't have an associated invoice (no invoice_line_items with this appointment_id)
 *
 * For each appointment:
 * - If is_paid is true: Create invoice with status PAID
 * - If is_paid is false: Create invoice with status SENT
 *
 * Run with: npx tsx scripts/generate-missing-appointment-invoices.ts
 */

import { PrismaClient, InvoiceStatus, TrainingAppointmentStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";

const prisma = new PrismaClient();

// German VAT rate
const TAX_RATE = new Decimal(0.19);

interface GenerationStats {
  appointmentsProcessed: number;
  appointmentsWithMissingInvoices: number;
  invoicesCreated: number;
  paidInvoicesCreated: number;
  sentInvoicesCreated: number;
  errors: { appointmentId: string; error: string }[];
}

/**
 * Generate German-compliant invoice number
 * Format: RE-YYYY-XXXXX (e.g., RE-2025-00001)
 */
async function generateInvoiceNumber(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]
): Promise<{
  prefix: string;
  year: number;
  sequence: number;
  formatted: string;
}> {
  const prefix = "RE"; // Service invoice
  const year = new Date().getFullYear();

  // Get the highest sequence for this prefix and year
  const lastInvoice = await tx.trainingInvoice.findFirst({
    where: {
      invoice_prefix: prefix,
      invoice_year: year,
    },
    orderBy: {
      invoice_sequence: "desc",
    },
    select: {
      invoice_sequence: true,
    },
  });

  const sequence = (lastInvoice?.invoice_sequence ?? 0) + 1;
  const formatted = `${prefix}-${year}-${String(sequence).padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

async function generateMissingInvoices(): Promise<GenerationStats> {
  const stats: GenerationStats = {
    appointmentsProcessed: 0,
    appointmentsWithMissingInvoices: 0,
    invoicesCreated: 0,
    paidInvoicesCreated: 0,
    sentInvoicesCreated: 0,
    errors: [],
  };

  console.log("🔍 Finding appointments without invoices...\n");

  // Get all non-cancelled appointments with price > 0
  const appointments = await prisma.trainingAppointment.findMany({
    where: {
      deleted_at: null,
      cancelled_at: null,
      status: {
        notIn: [TrainingAppointmentStatus.CANCELLED],
      },
      price: {
        gt: 0,
      },
    },
    include: {
      student: true,
      payer_benefactor: true,
      payer_student: true,
      product: true,
      class: true,
    },
    orderBy: {
      start: "asc",
    },
  });

  console.log(`📚 Found ${appointments.length} appointments with price > 0\n`);

  // Find which appointments already have invoices
  const appointmentIdsWithInvoices = new Set(
    (
      await prisma.invoice_line_items.findMany({
        where: {
          appointment_id: {
            not: null,
          },
        },
        select: {
          appointment_id: true,
        },
      })
    )
      .map(item => item.appointment_id)
      .filter((id): id is string => id !== null)
  );

  console.log(`📄 Found ${appointmentIdsWithInvoices.size} appointments already with invoices\n`);

  for (const appointment of appointments) {
    stats.appointmentsProcessed++;

    // Skip if already has invoice
    if (appointmentIdsWithInvoices.has(appointment.id)) {
      continue;
    }

    stats.appointmentsWithMissingInvoices++;

    const price = new Decimal(appointment.price?.toString() || "0");
    const units = appointment.units || 1;

    // Determine payer - benefactor takes priority over student
    const studentId = appointment.student_id;
    const benefactorId = appointment.payer_benefactor_id;

    console.log(
      `📝 Appointment: ${appointment.type} - ${appointment.start.toLocaleDateString("de-DE")}`
    );
    console.log(`   ID: ${appointment.id}`);
    console.log(`   Student: ${appointment.student.first_name} ${appointment.student.last_name}`);
    console.log(`   Price: ${price.toFixed(2)} €`);
    console.log(`   Units: ${units}`);
    console.log(`   Is Paid: ${appointment.is_paid}`);
    console.log(`   Status: ${appointment.status}`);

    try {
      await prisma.$transaction(async tx => {
        // Generate invoice number
        const { prefix, year, sequence, formatted } = await generateInvoiceNumber(tx);

        // Calculate totals
        const unitPrice = price;
        const lineTotal = unitPrice.times(units);
        const lineTax = lineTotal.times(TAX_RATE);
        const subtotal = lineTotal;
        const taxAmount = lineTax;
        const totalAmount = subtotal.plus(taxAmount);

        // Due date: 14 days from appointment date
        const dueDate = new Date(appointment.start);
        dueDate.setDate(dueDate.getDate() + 14);

        // Determine invoice status based on is_paid flag
        const isPaid = appointment.is_paid === true;
        const invoiceStatus: InvoiceStatus = isPaid ? InvoiceStatus.PAID : InvoiceStatus.SENT;

        // Create the invoice
        const invoice = await tx.trainingInvoice.create({
          data: {
            student: { connect: { id: studentId } },
            ...(benefactorId && { benefactor: { connect: { id: benefactorId } } }),
            invoice_prefix: prefix,
            invoice_year: year,
            invoice_sequence: sequence,
            invoice_number_formatted: formatted,
            invoice_type: "SERVICE",
            issue_date: appointment.start,
            due_date: dueDate,
            delivery_date: appointment.start, // Leistungsdatum (§14 UStG)
            subtotal,
            tax_amount: taxAmount,
            total_amount: totalAmount,
            amount_paid: isPaid ? totalAmount : new Decimal(0),
            balance_due: isPaid ? new Decimal(0) : totalAmount,
            status: invoiceStatus,
            payment_type: "STANDARD",
            note: `Rechnung für ${appointment.type} am ${appointment.start.toLocaleDateString("de-DE")}`,
            ...(isPaid && { paid_at: appointment.start }),
          },
        });

        // Create line item for the appointment
        await tx.invoice_line_items.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoice.id } },
            description: `${appointment.product?.name || appointment.type} - ${appointment.start.toLocaleDateString("de-DE")}`,
            quantity: units,
            unit_price: unitPrice,
            tax_rate: TAX_RATE,
            line_total: lineTotal,
            line_tax: lineTax,
            appointment_id: appointment.id,
          },
        });

        // Create audit log
        await tx.invoiceAuditLog.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoice.id } },
            action: "CREATED",
            field_changes: {
              status: { old: null, new: invoiceStatus },
              total_amount: { old: null, new: totalAmount.toString() },
              invoice_number: { old: null, new: formatted },
              source: { old: null, new: "backfill_script" },
              appointment_id: { old: null, new: appointment.id },
            },
          },
        });

        stats.invoicesCreated++;
        if (isPaid) {
          stats.paidInvoicesCreated++;
        } else {
          stats.sentInvoicesCreated++;
        }

        console.log(
          `   ✅ Created invoice ${formatted} (${invoiceStatus}) - ${totalAmount.toFixed(2)} €\n`
        );
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      stats.errors.push({ appointmentId: appointment.id, error: errorMessage });
      console.log(`   ❌ Error: ${errorMessage}\n`);
    }
  }

  return stats;
}

async function main() {
  console.log("=".repeat(60));
  console.log("  Generate Missing Appointment Invoices");
  console.log("=".repeat(60));
  console.log();

  try {
    const stats = await generateMissingInvoices();

    console.log("=".repeat(60));
    console.log("  Summary");
    console.log("=".repeat(60));
    console.log(`  Appointments processed:           ${stats.appointmentsProcessed}`);
    console.log(`  Appointments missing invoices:    ${stats.appointmentsWithMissingInvoices}`);
    console.log(`  Invoices created:                 ${stats.invoicesCreated}`);
    console.log(`    - PAID:                         ${stats.paidInvoicesCreated}`);
    console.log(`    - SENT (unpaid):                ${stats.sentInvoicesCreated}`);
    console.log(`  Errors:                           ${stats.errors.length}`);

    if (stats.errors.length > 0) {
      console.log("\n  Errors encountered:");
      for (const err of stats.errors) {
        console.log(`    - Appointment ${err.appointmentId}: ${err.error}`);
      }
    }

    console.log("=".repeat(60));
    console.log();

    if (stats.invoicesCreated > 0) {
      console.log(`✅ Successfully created ${stats.invoicesCreated} invoices!`);
      console.log(`   - ${stats.paidInvoicesCreated} marked as PAID`);
      console.log(`   - ${stats.sentInvoicesCreated} marked as SENT (outstanding)`);
    } else {
      console.log("✅ All appointments already have invoices.");
    }
  } catch (error) {
    console.error("❌ Script failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
