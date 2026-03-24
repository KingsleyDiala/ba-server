/**
 * Tax Calculation Utilities
 * Handles both gross (prices include tax) and net (prices exclude tax) pricing models.
 *
 * German B2C context: prices are typically gross (Bruttopreise).
 * Invoices must show net + VAT separately per §14 UStG.
 */

import { Decimal } from "@prisma/client/runtime/library";
import prisma from "../prismaClient.js";

const DEFAULT_TAX_RATE = new Decimal("0.19");

export interface TaxCalculation {
  /** Net amount (before tax) */
  netAmount: Decimal;
  /** Tax amount */
  taxAmount: Decimal;
  /** Gross amount (after tax) */
  grossAmount: Decimal;
  /** Tax rate used (as decimal, e.g. 0.19) */
  taxRate: Decimal;
}

/**
 * Calculate tax breakdown from a line total.
 *
 * @param lineTotal - The price amount (could be gross or net depending on pricesIncludeTax)
 * @param taxRate - Tax rate as decimal (e.g. 0.19 for 19%). Defaults to 0.19
 * @param pricesIncludeTax - If true, lineTotal is gross (includes tax). If false, lineTotal is net.
 * @returns Tax breakdown with net, tax, and gross amounts
 *
 * @example
 * // Gross pricing (German B2C default): 130 EUR includes 19% VAT
 * calculateTax(new Decimal(130), new Decimal(0.19), true)
 * // -> { netAmount: 109.24, taxAmount: 20.76, grossAmount: 130.00 }
 *
 * // Net pricing: 130 EUR + 19% VAT
 * calculateTax(new Decimal(130), new Decimal(0.19), false)
 * // -> { netAmount: 130.00, taxAmount: 24.70, grossAmount: 154.70 }
 */
export function calculateTax(
  lineTotal: Decimal,
  taxRate: Decimal = DEFAULT_TAX_RATE,
  pricesIncludeTax: boolean = true
): TaxCalculation {
  if (pricesIncludeTax) {
    // EXTRACTIVE: lineTotal is gross, extract tax
    // net = gross / (1 + taxRate)
    // tax = gross - net
    const divisor = new Decimal(1).plus(taxRate);
    const netAmount = lineTotal.dividedBy(divisor).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const taxAmount = lineTotal.minus(netAmount);
    return {
      netAmount,
      taxAmount,
      grossAmount: lineTotal,
      taxRate,
    };
  } else {
    // ADDITIVE: lineTotal is net, add tax on top
    // tax = net * taxRate
    // gross = net + tax
    const taxAmount = lineTotal.times(taxRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const grossAmount = lineTotal.plus(taxAmount);
    return {
      netAmount: lineTotal,
      taxAmount,
      grossAmount,
      taxRate,
    };
  }
}

/**
 * Calculate tax for a line item (unit price x quantity)
 */
export function calculateLineTax(
  unitPrice: Decimal,
  quantity: number,
  taxRate: Decimal = DEFAULT_TAX_RATE,
  pricesIncludeTax: boolean = true
): TaxCalculation & { lineTotal: Decimal } {
  const lineTotal = unitPrice.times(quantity);
  const tax = calculateTax(lineTotal, taxRate, pricesIncludeTax);
  return {
    ...tax,
    lineTotal,
  };
}

/**
 * Get the tax configuration from company settings.
 * Reads from DB on each call — consider adding request-scoped caching
 * at the controller level if performance becomes a concern.
 */
export async function getTaxConfig(): Promise<{
  pricesIncludeTax: boolean;
  defaultTaxRate: Decimal;
}> {
  try {
    const settings = await prisma.companySettings.findFirst({
      select: {
        prices_include_tax: true,
        default_tax_rate: true,
      },
    });

    return {
      pricesIncludeTax: settings?.prices_include_tax ?? true,
      defaultTaxRate: settings?.default_tax_rate
        ? new Decimal(settings.default_tax_rate.toString()).dividedBy(100)
        : DEFAULT_TAX_RATE,
    };
  } catch {
    // Fallback to defaults if companySettings is unavailable (e.g., in tests)
    return {
      pricesIncludeTax: true,
      defaultTaxRate: DEFAULT_TAX_RATE,
    };
  }
}

export { DEFAULT_TAX_RATE };
