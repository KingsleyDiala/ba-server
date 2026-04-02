/**
 * Registration Fee Service
 *
 * Handles automatic booking of registration fees when a student is created.
 * Fees are booked based on PriceListItems with `auto_book_on_registration = true`.
 */

import prisma from "../../../prismaClient.js";
import { CreditTransaction, Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { calculateTax, getTaxConfig } from "@/utils/tax-utils.js";

/**
 * Result of auto-booking registration fees
 */
export interface AutoBookRegistrationFeesResult {
  /** Created credit transactions */
  transactions: CreditTransaction[];
  /** Total amount booked */
  totalAmount: Decimal;
  /** Details of items booked */
  itemsBooked: Array<{
    description: string;
    amount: Decimal;
    classId?: string;
    className?: string;
    priceListItemId: string;
  }>;
}

/**
 * Auto-book registration fees for a newly created student
 *
 * Queries PriceListItems where `auto_book_on_registration = true` and creates
 * CreditTransactions (DEDUCTION type) for each applicable fee.
 *
 * IMPORTANT: This function is atomic - all transactions and balance updates
 * are wrapped in a single database transaction. If any operation fails,
 * all changes are rolled back.
 *
 * @param studentId - The student's ID
 * @param classIds - Array of class IDs the student is enrolled in
 * @param priceListId - The price list ID to use for pricing
 * @param tx - Optional transaction client for atomic operations (if already in a transaction)
 * @returns Object containing created transactions and total amount
 */
export async function autoBookRegistrationFeesService(
  studentId: string,
  classIds: string[],
  priceListId: string,
  tx?: Prisma.TransactionClient
): Promise<AutoBookRegistrationFeesResult> {
  // If already in a transaction, use the provided client
  // Otherwise, wrap everything in a new transaction for atomicity
  if (tx) {
    return executeAutoBookRegistrationFees(studentId, classIds, priceListId, tx);
  }

  // Wrap in transaction for atomicity
  return prisma.$transaction(async txClient => {
    return executeAutoBookRegistrationFees(studentId, classIds, priceListId, txClient);
  });
}

/**
 * Internal implementation - executes the auto-booking logic
 * Must always be called within a transaction context
 */
async function executeAutoBookRegistrationFees(
  studentId: string,
  classIds: string[],
  priceListId: string,
  client: Prisma.TransactionClient
): Promise<AutoBookRegistrationFeesResult> {
  // Query price list items that should be auto-booked
  const autoBookItems = await client.priceListItem.findMany({
    where: {
      price_list_id: priceListId,
      auto_book_on_registration: true,
      status: "ACTIVE",
      deleted_at: null,
      archived_at: null,
    },
    include: {
      entry_type: {
        select: { name: true },
      },
      class: {
        select: { id: true, name: true },
      },
      tax_rate: {
        select: { rate: true },
      },
    },
  });

  if (autoBookItems.length === 0) {
    return {
      transactions: [],
      totalAmount: new Decimal(0),
      itemsBooked: [],
    };
  }

  const transactions: CreditTransaction[] = [];
  const itemsBooked: AutoBookRegistrationFeesResult["itemsBooked"] = [];
  let totalAmount = new Decimal(0);

  // Group items by entry type for processing
  const itemsByEntryType = new Map<string, typeof autoBookItems>();

  for (const item of autoBookItems) {
    const entryTypeName = item.entry_type.name;
    if (!itemsByEntryType.has(entryTypeName)) {
      itemsByEntryType.set(entryTypeName, []);
    }
    itemsByEntryType.get(entryTypeName)!.push(item);
  }

  // Process each entry type
  for (const [entryTypeName, items] of itemsByEntryType) {
    // Get any item from the group to check charge_per_class flag
    const sampleItem = items[0];

    if (sampleItem.charge_per_class) {
      // Charge for each class the student is enrolled in
      for (const classId of classIds) {
        // Find the price list item for this specific class
        const matchingItem = items.find(item => item.class_id === classId);

        if (matchingItem) {
          const amount = new Decimal(matchingItem.main_class_price);
          const description = `${entryTypeName} - ${matchingItem.class.name}`;

          const transaction = await client.creditTransaction.create({
            data: {
              student_id: studentId,
              amount: amount,
              type: "DEDUCTION",
              description,
              date: new Date(),
              auto_booked: true,
              price_list_item_id: matchingItem.id,
            },
          });

          transactions.push(transaction);
          itemsBooked.push({
            description,
            amount,
            classId: matchingItem.class_id,
            className: matchingItem.class.name,
            priceListItemId: matchingItem.id,
          });
          totalAmount = totalAmount.add(amount);
        }
      }
    } else {
      // Charge once regardless of number of classes
      // Use the first matching class from the student's enrolled classes
      let matchingItem: (typeof items)[0] | undefined;

      for (const classId of classIds) {
        matchingItem = items.find(item => item.class_id === classId);
        if (matchingItem) {
          break;
        }
      }

      if (matchingItem) {
        const amount = new Decimal(matchingItem.main_class_price);
        const description = `${entryTypeName}`;

        const transaction = await client.creditTransaction.create({
          data: {
            student_id: studentId,
            amount: amount,
            type: "DEDUCTION",
            description,
            date: new Date(),
            auto_booked: true,
            price_list_item_id: matchingItem.id,
          },
        });

        transactions.push(transaction);
        itemsBooked.push({
          description,
          amount,
          classId: matchingItem.class_id,
          className: matchingItem.class.name,
          priceListItemId: matchingItem.id,
        });
        totalAmount = totalAmount.add(amount);
      }
    }
  }

  // Note: student's to_pay is updated in registrationInvoiceService
  // after the invoice total (including tax) is calculated.
  // This ensures to_pay matches the invoice's tax-inclusive total.

  return {
    transactions,
    totalAmount,
    itemsBooked,
  };
}

/**
 * Get all auto-booked fees for a student
 */
export async function getAutoBookedFeesForStudent(studentId: string): Promise<CreditTransaction[]> {
  return prisma.creditTransaction.findMany({
    where: {
      student_id: studentId,
      auto_booked: true,
      deleted_at: null,
    },
    include: {
      price_list_item: {
        include: {
          entry_type: true,
          class: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });
}

/**
 * Refund an auto-booked fee
 *
 * Creates a refund transaction (ADDITION) that reverses the original deduction.
 * Updates the student's to_pay balance accordingly.
 */
export async function refundAutoBookedFee(
  transactionId: string,
  reason: string
): Promise<CreditTransaction> {
  // Get the original transaction
  const originalTransaction = await prisma.creditTransaction.findUnique({
    where: { id: transactionId },
  });

  if (!originalTransaction) {
    throw new Error("Transaction not found");
  }

  if (!originalTransaction.auto_booked) {
    throw new Error("Transaction was not auto-booked");
  }

  if (originalTransaction.type !== "DEDUCTION") {
    throw new Error("Can only refund deduction transactions");
  }

  // Get tax configuration before transaction
  const taxConfig = await getTaxConfig();

  return prisma.$transaction(async tx => {
    // Create refund transaction
    const refundTransaction = await tx.creditTransaction.create({
      data: {
        student_id: originalTransaction.student_id,
        amount: originalTransaction.amount,
        type: "REFUND",
        description: `Rückerstattung: ${originalTransaction.description}`,
        date: new Date(),
        auto_booked: false, // Refunds are not auto-booked
        original_transaction_id: originalTransaction.id,
        refund_reason: reason,
        price_list_item_id: originalTransaction.price_list_item_id,
      },
    });

    // Update student's to_pay balance (decrease by refund amount including tax)
    if (originalTransaction.student_id) {
      // Get the tax rate from the linked price list item
      const priceListItem = originalTransaction.price_list_item_id
        ? await tx.priceListItem.findUnique({
            where: { id: originalTransaction.price_list_item_id },
            include: { tax_rate: { select: { rate: true } } },
          })
        : null;
      const taxRate = priceListItem?.tax_rate?.rate
        ? new Decimal(priceListItem.tax_rate.rate.toString())
        : taxConfig.defaultTaxRate;
      const taxResult = calculateTax(
        originalTransaction.amount,
        taxRate,
        taxConfig.pricesIncludeTax
      );
      const grossAmount = taxResult.grossAmount;

      await tx.student.update({
        where: { id: originalTransaction.student_id },
        data: {
          to_pay: {
            decrement: grossAmount.toNumber(),
          },
        },
      });
    }

    return refundTransaction;
  });
}

/**
 * Calculate total auto-booked fees for a student
 */
export async function calculateAutoBookedFeesTotal(studentId: string): Promise<Decimal> {
  const result = await prisma.creditTransaction.aggregate({
    where: {
      student_id: studentId,
      auto_booked: true,
      type: "DEDUCTION",
      deleted_at: null,
    },
    _sum: {
      amount: true,
    },
  });

  return result._sum.amount || new Decimal(0);
}
