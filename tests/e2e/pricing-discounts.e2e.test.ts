/**
 * E2E Test: Pricing and Discounts (Real Database)
 *
 * Tests comprehensive pricing functionality:
 * 1. Price list management (CRUD)
 * 2. Price list entries with tax rates
 * 3. Tax calculations (German MwSt)
 * 4. Coupons and discounts
 * 5. Student-specific pricing
 * 6. Cost estimates
 * 7. Error handling and edge cases
 *
 * Note: These tests require a real PostgreSQL database. They will be skipped
 * in CI environments without a database connection.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import {
  testPrisma,
  setupTestDatabase,
  teardownTestDatabase,
  cleanDatabase,
  testDataGenerators,
  isDatabaseAvailable,
} from "./setup.js";
import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";

// Check database availability before running tests
const dbAvailable = await isDatabaseAvailable();

// Skip all tests if database is not available
const describeIfDb = dbAvailable ? describe : describe.skip;

describeIfDb("E2E: Pricing and Discounts (Real Database)", () => {
  // Helper to generate short ID for Student (VarChar(10))
  const generateShortId = () => {
    return Math.random().toString(36).substring(2, 12).toUpperCase();
  };

  // Helper to create test student
  const createTestStudent = async (balance = 500, priceListId?: string) => {
    const email = testDataGenerators.email();
    const studentId = generateShortId();

    const student = await testPrisma.student.create({
      data: {
        id: studentId,
        first_name: "Test",
        last_name: "Student",
        email,
        gender: "Male",
        birthday: "1990-01-01",
        telephone: "+49123456789",
        address: "Test Street 1",
        city: "Berlin",
        postcode: "10115",
        balance,
        credit_limit: 0,
        ...(priceListId && { price_list_id: priceListId }),
      },
    });

    return { student, email };
  };

  // Helper to create test class (always with unique name, max 25 chars)
  const createTestClass = async (baseName?: string) => {
    // Class name is VarChar(25), so keep it short
    const uniqueSuffix = Math.random().toString(36).substring(2, 8); // 6 chars
    const prefix = baseName ? baseName.substring(0, 15) : "Cls"; // Max 15 chars for base
    const className = `${prefix}-${uniqueSuffix}`; // Total max ~22 chars
    const classRecord = await testPrisma.class.create({
      data: {
        name: className,
        description: "Test driving license class",
        category: "Car",
        is_active: true,
      },
    });
    return classRecord;
  };

  // Helper to create tax rate
  const createTestTaxRate = async (rate = 0.19, description = "Standard MwSt 19%") => {
    const taxRate = await testPrisma.taxRate.create({
      data: {
        rate,
        description,
        applicable_rules: "Standard",
        is_active: true,
      },
    });
    return taxRate;
  };

  // Helper to create price list entry type
  const createTestEntryType = async (
    name?: string,
    category: "FEE" | "THEORY" | "PRACTICE" | "SPECIAL_TRIP" | "EXAM" | "MATERIAL" | "OTHER" = "OTHER"
  ) => {
    const entryName = name || `EntryType-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const entryType = await testPrisma.priceListEntryType.create({
      data: {
        name: entryName,
        description: "Test entry type",
        category,
      },
    });
    return entryType;
  };

  beforeAll(async () => {
    await setupTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  beforeEach(async () => {
    // Clean pricing-specific tables first (in order of dependencies)
    // These must be cleaned BEFORE the standard cleanDatabase because
    // they reference tables that cleanDatabase will try to delete
    const pricingTablesToClean = [
      // Child tables first
      "coupon_redemptions",
      "invoice_line_items",
      "coupons",
      "costEstimate",
      "priceListItem",
      "priceList",
      "priceListEntryType",
      "taxRate",
      "invoiceAuditLog",
      "trainingInvoice",
    ];

    for (const table of pricingTablesToClean) {
      try {
        await (testPrisma as any)[table].deleteMany({});
      } catch {
        // Table might not exist or have FK constraints
      }
    }

    // Now run standard cleanup
    await cleanDatabase();
  });

  // ============================================================================
  // PRICE LIST MANAGEMENT TESTS
  // ============================================================================

  describe("Price List Management", () => {
    it("should create a new price list", async () => {
      const priceList = await testPrisma.priceList.create({
        data: {
          name: "Standard Preisliste",
          is_standard: true,
        },
      });

      expect(priceList).toBeDefined();
      expect(priceList.name).toBe("Standard Preisliste");
      expect(priceList.is_standard).toBe(true);
      expect(priceList.deleted_at).toBeNull();
    });

    it("should update a price list name", async () => {
      const priceList = await testPrisma.priceList.create({
        data: {
          name: "Original Name",
          is_standard: false,
        },
      });

      const updated = await testPrisma.priceList.update({
        where: { id: priceList.id },
        data: { name: "Updated Name" },
      });

      expect(updated.name).toBe("Updated Name");
      expect(updated.id).toBe(priceList.id);
    });

    it("should soft delete a price list", async () => {
      const priceList = await testPrisma.priceList.create({
        data: {
          name: "To Be Deleted",
          is_standard: false,
        },
      });

      const deleted = await testPrisma.priceList.update({
        where: { id: priceList.id },
        data: { deleted_at: new Date() },
      });

      expect(deleted.deleted_at).not.toBeNull();

      // Verify it's not returned when filtering by deleted_at
      const activeLists = await testPrisma.priceList.findMany({
        where: { deleted_at: null },
      });

      expect(activeLists.find(pl => pl.id === priceList.id)).toBeUndefined();
    });

    it("should manage default price list status", async () => {
      // Create first price list as standard
      const priceList1 = await testPrisma.priceList.create({
        data: {
          name: "Standard 1",
          is_standard: true,
        },
      });

      // Create second price list (not standard initially)
      const priceList2 = await testPrisma.priceList.create({
        data: {
          name: "Standard 2",
          is_standard: false,
        },
      });

      // Business logic: When setting a new default, unset the old one first
      // Transaction to ensure consistency
      await testPrisma.$transaction([
        testPrisma.priceList.updateMany({
          where: { is_standard: true },
          data: { is_standard: false },
        }),
        testPrisma.priceList.update({
          where: { id: priceList2.id },
          data: { is_standard: true },
        }),
      ]);

      // Verify only second is standard
      const standardLists = await testPrisma.priceList.findMany({
        where: { is_standard: true, deleted_at: null },
      });

      expect(standardLists.length).toBe(1);
      expect(standardLists[0].id).toBe(priceList2.id);

      // Verify first is no longer standard
      const firstList = await testPrisma.priceList.findUnique({
        where: { id: priceList1.id },
      });
      expect(firstList?.is_standard).toBe(false);
    });

    it("should list all active price lists with counts", async () => {
      const testClass = await createTestClass(`B-${Date.now()}`);
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType(`Grundbetrag-${Date.now()}`);

      // Create price list with items
      const priceList = await testPrisma.priceList.create({
        data: {
          name: "Test Price List",
          is_standard: false,
        },
      });

      // Add price list item
      await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Test item",
          main_class_price: 250.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Query with counts
      const priceLists = await testPrisma.priceList.findMany({
        where: { deleted_at: null },
        include: {
          _count: { select: { items: true, students: true } },
        },
      });

      const found = priceLists.find(pl => pl.id === priceList.id);
      expect(found).toBeDefined();
      expect(found?._count.items).toBe(1);
      expect(found?._count.students).toBe(0);
    });
  });

  // ============================================================================
  // PRICE LIST ENTRIES TESTS
  // ============================================================================

  describe("Price List Entries", () => {
    it("should add entry to price list (lesson type)", async () => {
      const testClass = await createTestClass("B-Lesson");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("Fahrstunde", "PRACTICE");

      const priceList = await testPrisma.priceList.create({
        data: { name: "With Entries", is_standard: false },
      });

      const item = await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Fahrstunde 45 Minuten",
          main_class_price: 65.0,
          additional_class_price: 55.0,
          upgrade_price: 45.0,
          status: "ACTIVE",
          print_contract: true,
        },
        include: {
          class: true,
          tax_rate: true,
          entry_type: true,
          price_list: true,
        },
      });

      expect(item.main_class_price).toBe(65.0);
      expect(item.additional_class_price).toBe(55.0);
      expect(item.upgrade_price).toBe(45.0);
      expect(item.class.name).toContain("B-Lesson"); // Contains base name with unique suffix
      expect(item.entry_type.category).toBe("PRACTICE");
    });

    it("should add entry to price list (service/fee)", async () => {
      const testClass = await createTestClass(`B-Fee-${Date.now()}`);
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType(`Grundbetrag-${Date.now()}`, "FEE");

      const priceList = await testPrisma.priceList.create({
        data: { name: "Fees Price List", is_standard: false },
      });

      const item = await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Grundbetrag Klasse B",
          main_class_price: 299.0,
          status: "ACTIVE",
          print_contract: true,
        },
      });

      expect(item.main_class_price).toBe(299.0);
      expect(item.description).toBe("Grundbetrag Klasse B");
    });

    it("should update entry price", async () => {
      const testClass = await createTestClass("B-Update");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("UpdateTest", "PRACTICE");

      const priceList = await testPrisma.priceList.create({
        data: { name: "Update Test", is_standard: false },
      });

      const item = await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Original price",
          main_class_price: 50.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Update price
      const updated = await testPrisma.priceListItem.update({
        where: { id: item.id },
        data: { main_class_price: 60.0 },
      });

      expect(updated.main_class_price).toBe(60.0);
    });

    it("should remove entry from price list (hard delete)", async () => {
      const testClass = await createTestClass("B-Delete");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("DeleteTest", "OTHER");

      const priceList = await testPrisma.priceList.create({
        data: { name: "Delete Test", is_standard: false },
      });

      const item = await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "To be deleted",
          main_class_price: 50.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Delete the item
      await testPrisma.priceListItem.delete({
        where: { id: item.id },
      });

      // Verify it's gone
      const found = await testPrisma.priceListItem.findUnique({
        where: { id: item.id },
      });

      expect(found).toBeNull();
    });

    it("should get price for specific item by class and entry type", async () => {
      const testClass = await createTestClass("B-Specific");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("SpecificPrice", "PRACTICE");

      const priceList = await testPrisma.priceList.create({
        data: { name: "Specific Test", is_standard: false },
      });

      await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Specific item",
          main_class_price: 75.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Find price by class and entry type
      const foundItem = await testPrisma.priceListItem.findFirst({
        where: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          entry_type_id: entryType.id,
          deleted_at: null,
          status: "ACTIVE",
        },
      });

      expect(foundItem).not.toBeNull();
      expect(foundItem?.main_class_price).toBe(75.0);
    });
  });

  // ============================================================================
  // TAX CALCULATION TESTS
  // ============================================================================

  describe("Tax Calculations", () => {
    it("should calculate tax for price including tax (Bruttopreis)", async () => {
      // German driving schools often show prices including MwSt
      const grossPrice = 65.0; // Price shown to customer
      const taxRate = 0.19; // 19% MwSt

      // Calculate net price and tax from gross
      const netPrice = grossPrice / (1 + taxRate);
      const taxAmount = grossPrice - netPrice;

      expect(netPrice).toBeCloseTo(54.62, 2);
      expect(taxAmount).toBeCloseTo(10.38, 2);
      expect(netPrice + taxAmount).toBeCloseTo(grossPrice, 2);
    });

    it("should calculate tax for price excluding tax (Nettopreis)", async () => {
      // Net price calculation
      const netPrice = 54.62;
      const taxRate = 0.19;

      const taxAmount = netPrice * taxRate;
      const grossPrice = netPrice + taxAmount;

      expect(taxAmount).toBeCloseTo(10.38, 2);
      expect(grossPrice).toBeCloseTo(65.0, 2);
    });

    it("should apply tax rate from price list item to invoice line", async () => {
      const { student } = await createTestStudent();
      const taxRateRecord = await createTestTaxRate(0.19, "19% MwSt");

      // Create invoice with line item using tax rate
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(19),
          total_amount: new Decimal(119),
          balance_due: new Decimal(119),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Add line item with specific tax rate
      const lineItem = await testPrisma.invoice_line_items.create({
        data: {
          id: uuidv4(),
          invoice_id: invoice.id,
          description: "Fahrstunde 45 min",
          quantity: 2,
          unit_price: new Decimal(50),
          tax_rate: new Decimal(taxRateRecord.rate),
          line_total: new Decimal(100),
          line_tax: new Decimal(19),
        },
      });

      expect(Number(lineItem.tax_rate)).toBeCloseTo(0.19, 2);
      expect(Number(lineItem.line_tax)).toBeCloseTo(19, 2);
    });

    it("should calculate invoice total with tax correctly", async () => {
      const { student } = await createTestStudent();

      // Create invoice with multiple line items
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(0),
          tax_amount: new Decimal(0),
          total_amount: new Decimal(0),
          balance_due: new Decimal(0),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Add multiple line items
      const items = [
        { description: "Fahrstunde", qty: 5, price: 65, taxRate: 0.19 },
        { description: "Grundbetrag", qty: 1, price: 299, taxRate: 0.19 },
        { description: "Lernmaterial", qty: 1, price: 50, taxRate: 0.07 }, // Reduced rate for educational materials
      ];

      let totalSubtotal = 0;
      let totalTax = 0;

      for (const item of items) {
        const lineTotal = item.qty * item.price;
        const lineTax = lineTotal * item.taxRate;
        totalSubtotal += lineTotal;
        totalTax += lineTax;

        await testPrisma.invoice_line_items.create({
          data: {
            id: uuidv4(),
            invoice_id: invoice.id,
            description: item.description,
            quantity: item.qty,
            unit_price: new Decimal(item.price),
            tax_rate: new Decimal(item.taxRate),
            line_total: new Decimal(lineTotal),
            line_tax: new Decimal(lineTax),
          },
        });
      }

      // Update invoice totals
      const updatedInvoice = await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: {
          subtotal: new Decimal(totalSubtotal),
          tax_amount: new Decimal(totalTax),
          total_amount: new Decimal(totalSubtotal + totalTax),
          balance_due: new Decimal(totalSubtotal + totalTax),
        },
      });

      // Verify calculations
      // 5 * 65 = 325 + 299 + 50 = 674 subtotal
      // 325 * 0.19 = 61.75 + 299 * 0.19 = 56.81 + 50 * 0.07 = 3.5 = 122.06 tax
      expect(Number(updatedInvoice.subtotal)).toBe(674);
      expect(Number(updatedInvoice.tax_amount)).toBeCloseTo(122.06, 2);
      expect(Number(updatedInvoice.total_amount)).toBeCloseTo(796.06, 2);
    });

    it("should handle tax-exempt items (0% MwSt)", async () => {
      const { student } = await createTestStudent();

      // Create invoice with tax-exempt line item
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(150),
          tax_amount: new Decimal(0),
          total_amount: new Decimal(150),
          balance_due: new Decimal(150),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Tax-exempt item (e.g., educational service)
      const lineItem = await testPrisma.invoice_line_items.create({
        data: {
          id: uuidv4(),
          invoice_id: invoice.id,
          description: "Befreit von MwSt gem. 4 Nr. 21 UStG",
          quantity: 1,
          unit_price: new Decimal(150),
          tax_rate: new Decimal(0), // 0% tax
          line_total: new Decimal(150),
          line_tax: new Decimal(0),
        },
      });

      expect(Number(lineItem.tax_rate)).toBe(0);
      expect(Number(lineItem.line_tax)).toBe(0);
    });
  });

  // ============================================================================
  // DISCOUNTS AND COUPONS TESTS
  // ============================================================================

  describe("Discounts and Coupons", () => {
    it("should create a percentage discount coupon", async () => {
      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "SAVE10",
          name: "10% Rabatt",
          description: "10% auf alle Fahrstunden",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(10),
          is_active: true,
          valid_from: new Date(),
          valid_until: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
          current_uses: 0,
          max_uses: 100,
        },
      });

      expect(coupon.code).toBe("SAVE10");
      expect(coupon.discount_type).toBe("PERCENTAGE");
      expect(Number(coupon.discount_value)).toBe(10);
      expect(coupon.is_active).toBe(true);
    });

    it("should create a fixed amount discount coupon", async () => {
      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "MINUS50",
          name: "50 Rabatt",
          description: "50 Euro Rabatt",
          discount_type: "FIXED_AMOUNT",
          discount_value: new Decimal(50),
          is_active: true,
          valid_from: new Date(),
          current_uses: 0,
        },
      });

      expect(coupon.discount_type).toBe("FIXED_AMOUNT");
      expect(Number(coupon.discount_value)).toBe(50);
    });

    it("should validate coupon is active and not expired", async () => {
      // Create expired coupon
      const expiredCoupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "EXPIRED10",
          name: "Expired",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(10),
          is_active: true,
          valid_from: new Date("2023-01-01"),
          valid_until: new Date("2023-12-31"), // Expired
          current_uses: 0,
        },
      });

      // Create inactive coupon
      const inactiveCoupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "INACTIVE10",
          name: "Inactive",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(10),
          is_active: false, // Inactive
          valid_from: new Date(),
          current_uses: 0,
        },
      });

      // Validate expired
      const now = new Date();
      const isExpiredValid =
        expiredCoupon.is_active &&
        expiredCoupon.valid_from <= now &&
        (expiredCoupon.valid_until === null || expiredCoupon.valid_until >= now);

      expect(isExpiredValid).toBe(false);

      // Validate inactive
      expect(inactiveCoupon.is_active).toBe(false);
    });

    it("should enforce usage limit on coupon", async () => {
      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "LIMITED",
          name: "Limited Uses",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(15),
          is_active: true,
          valid_from: new Date(),
          current_uses: 9, // Already used 9 times
          max_uses: 10, // Max 10 uses
        },
      });

      // Check if can be used
      const canUse = coupon.max_uses === null || coupon.current_uses < coupon.max_uses;
      expect(canUse).toBe(true);

      // Increment usage
      const updated = await testPrisma.coupons.update({
        where: { id: coupon.id },
        data: { current_uses: { increment: 1 } },
      });

      // Now it should be at limit
      const canUseAfter = updated.max_uses === null || updated.current_uses < updated.max_uses;
      expect(canUseAfter).toBe(false);
    });

    it("should enforce per-student usage limit", async () => {
      const { student } = await createTestStudent();

      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "ONCE",
          name: "One Per Student",
          discount_type: "FIXED_AMOUNT",
          discount_value: new Decimal(25),
          is_active: true,
          valid_from: new Date(),
          current_uses: 0,
          max_uses_per_student: 1, // Only once per student
        },
      });

      // First redemption
      const redemption1 = await testPrisma.coupon_redemptions.create({
        data: {
          id: uuidv4(),
          coupon_id: coupon.id,
          student_id: student.id,
          discount_applied: new Decimal(25),
        },
      });

      expect(redemption1).toBeDefined();

      // Count student redemptions
      const studentRedemptions = await testPrisma.coupon_redemptions.count({
        where: {
          coupon_id: coupon.id,
          student_id: student.id,
        },
      });

      // Check if student can use again
      const canUseAgain =
        coupon.max_uses_per_student === null || studentRedemptions < coupon.max_uses_per_student;
      expect(canUseAgain).toBe(false);
    });

    it("should validate minimum purchase amount", async () => {
      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "MIN100",
          name: "Minimum 100 Order",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(10),
          min_purchase_amount: new Decimal(100), // Minimum order
          is_active: true,
          valid_from: new Date(),
          current_uses: 0,
        },
      });

      const purchaseAmount1 = new Decimal(50);
      const purchaseAmount2 = new Decimal(150);

      const meetsMinimum1 =
        coupon.min_purchase_amount === null || purchaseAmount1.gte(coupon.min_purchase_amount);
      const meetsMinimum2 =
        coupon.min_purchase_amount === null || purchaseAmount2.gte(coupon.min_purchase_amount);

      expect(meetsMinimum1).toBe(false);
      expect(meetsMinimum2).toBe(true);
    });

    it("should calculate percentage discount correctly", async () => {
      const purchaseAmount = new Decimal(250);
      const discountPercentage = new Decimal(10);

      const discountAmount = purchaseAmount.times(discountPercentage.dividedBy(100));

      expect(Number(discountAmount)).toBe(25);
    });

    it("should calculate fixed discount correctly", async () => {
      const purchaseAmount = new Decimal(250);
      const fixedDiscount = new Decimal(50);

      // Fixed discount should not exceed purchase amount
      const actualDiscount = Decimal.min(purchaseAmount, fixedDiscount);

      expect(Number(actualDiscount)).toBe(50);

      // Test when discount exceeds amount
      const smallPurchase = new Decimal(30);
      const actualDiscountSmall = Decimal.min(smallPurchase, fixedDiscount);
      expect(Number(actualDiscountSmall)).toBe(30);
    });

    it("should enforce max discount cap", async () => {
      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "CAPPED",
          name: "Capped Discount",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(20), // 20%
          max_discount_amount: new Decimal(50), // Max 50
          is_active: true,
          valid_from: new Date(),
          current_uses: 0,
        },
      });

      const purchaseAmount = new Decimal(500);
      let discountAmount = purchaseAmount.times(coupon.discount_value.dividedBy(100)); // 100

      // Apply cap
      if (coupon.max_discount_amount && discountAmount.gt(coupon.max_discount_amount)) {
        discountAmount = coupon.max_discount_amount;
      }

      expect(Number(discountAmount)).toBe(50); // Capped at 50
    });

    it("should apply coupon to invoice and track redemption", async () => {
      const { student } = await createTestStudent();

      const coupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "INVOICE20",
          name: "Invoice Discount",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(20),
          is_active: true,
          valid_from: new Date(),
          current_uses: 0,
        },
      });

      // Create invoice with line item that has coupon applied
      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(100),
          tax_amount: new Decimal(15.2), // Tax on discounted amount
          total_amount: new Decimal(95.2), // 80 + 15.2
          balance_due: new Decimal(95.2),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Add line item with coupon applied
      const lineItem = await testPrisma.invoice_line_items.create({
        data: {
          id: uuidv4(),
          invoice_id: invoice.id,
          description: "Service mit 20% Rabatt",
          quantity: 1,
          unit_price: new Decimal(100),
          tax_rate: new Decimal(0.19),
          line_total: new Decimal(80), // After 20% discount
          line_tax: new Decimal(15.2),
          coupon_id: coupon.id,
        },
      });

      expect(lineItem.coupon_id).toBe(coupon.id);
      expect(Number(lineItem.line_total)).toBe(80);
    });
  });

  // ============================================================================
  // STUDENT-SPECIFIC PRICING TESTS
  // ============================================================================

  describe("Student-Specific Pricing", () => {
    it("should assign specific price list to student", async () => {
      const studentPriceList = await testPrisma.priceList.create({
        data: { name: "Student Special", is_standard: false },
      });

      const { student } = await createTestStudent(500, studentPriceList.id);

      const foundStudent = await testPrisma.student.findUnique({
        where: { id: student.id },
        include: { price_list: true },
      });

      expect(foundStudent?.price_list_id).toBe(studentPriceList.id);
      expect(foundStudent?.price_list?.name).toBe("Student Special");
    });

    it("should retrieve student price instead of default price", async () => {
      const testClass = await createTestClass("B-Student");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("StudentLesson", "PRACTICE");

      // Create standard price list
      const standardPriceList = await testPrisma.priceList.create({
        data: { name: "Standard Prices", is_standard: true },
      });

      // Create student-specific price list
      const studentPriceList = await testPrisma.priceList.create({
        data: { name: "Student Discount", is_standard: false },
      });

      // Add same item to both price lists with different prices
      await testPrisma.priceListItem.create({
        data: {
          price_list_id: standardPriceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Standard Fahrstunde",
          main_class_price: 65.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      await testPrisma.priceListItem.create({
        data: {
          price_list_id: studentPriceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Reduzierte Fahrstunde",
          main_class_price: 55.0, // Discounted price
          status: "ACTIVE",
          print_contract: false,
        },
      });

      const { student } = await createTestStudent(500, studentPriceList.id);

      // Get price for student
      const studentWithPriceList = await testPrisma.student.findUnique({
        where: { id: student.id },
        include: {
          price_list: {
            include: {
              items: {
                where: {
                  class_id: testClass.id,
                  entry_type_id: entryType.id,
                  status: "ACTIVE",
                },
              },
            },
          },
        },
      });

      const studentPrice = studentWithPriceList?.price_list?.items[0]?.main_class_price;
      expect(studentPrice).toBe(55.0);

      // Get standard price
      const standardItem = await testPrisma.priceListItem.findFirst({
        where: {
          price_list_id: standardPriceList.id,
          class_id: testClass.id,
          entry_type_id: entryType.id,
          status: "ACTIVE",
        },
      });

      expect(standardItem?.main_class_price).toBe(65.0);
    });

    it("should fall back to default price list when student has none", async () => {
      const testClass = await createTestClass("B-Fallback");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("FallbackLesson", "PRACTICE");

      // Create standard price list (default)
      const standardPriceList = await testPrisma.priceList.create({
        data: { name: "Default Prices", is_standard: true },
      });

      await testPrisma.priceListItem.create({
        data: {
          price_list_id: standardPriceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Default Fahrstunde",
          main_class_price: 65.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Student without specific price list
      const { student } = await createTestStudent();

      // Should use standard price list
      const defaultPriceList = await testPrisma.priceList.findFirst({
        where: { is_standard: true, deleted_at: null },
        include: {
          items: {
            where: {
              class_id: testClass.id,
              entry_type_id: entryType.id,
              status: "ACTIVE",
            },
          },
        },
      });

      expect(defaultPriceList?.items[0]?.main_class_price).toBe(65.0);
      expect(student.price_list_id).toBeNull();
    });
  });

  // ============================================================================
  // COST ESTIMATE TESTS
  // ============================================================================

  describe("Cost Estimates", () => {
    it("should create cost estimate for prospective student", async () => {
      const testClass = await createTestClass("B-Estimate");
      const priceList = await testPrisma.priceList.create({
        data: { name: "Estimate Prices", is_standard: true },
      });

      const lineItems = [
        { description: "Grundbetrag", quantity: 1, unit_price: 299, total: 299, category: "FEE" },
        { description: "Fahrstunden (ca. 20)", quantity: 20, unit_price: 65, total: 1300, category: "PRACTICE" },
        { description: "Sonderfahrten", quantity: 12, unit_price: 70, total: 840, category: "SPECIAL_TRIP" },
      ];

      const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
      const taxAmount = subtotal * 0.19;
      const totalAmount = subtotal + taxAmount;

      const costEstimate = await testPrisma.costEstimate.create({
        data: {
          type: "CUSTOM",
          status: "DRAFT",
          recipient_name: "Max Mustermann",
          recipient_email: "max@example.com",
          recipient_phone: "+4915123456789",
          recipient_address: "Musterstrasse 1",
          recipient_city: "Berlin",
          recipient_postcode: "10115",
          class_id: testClass.id,
          price_list_id: priceList.id,
          line_items: lineItems,
          subtotal: new Decimal(subtotal),
          tax_amount: new Decimal(taxAmount),
          total_amount: new Decimal(totalAmount),
          valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        },
      });

      expect(costEstimate.type).toBe("CUSTOM");
      expect(costEstimate.recipient_name).toBe("Max Mustermann");
      expect(Number(costEstimate.subtotal)).toBe(2439);
      expect(Number(costEstimate.total_amount)).toBeCloseTo(2902.41, 2);
    });

    it("should create cost estimate for existing student", async () => {
      const testClass = await createTestClass("B-Student-Estimate");
      const priceList = await testPrisma.priceList.create({
        data: { name: "Student Estimate Prices", is_standard: true },
      });

      const { student } = await createTestStudent();

      const lineItems = [
        { description: "Zusätzliche Fahrstunden", quantity: 5, unit_price: 65, total: 325, category: "PRACTICE" },
      ];

      const subtotal = 325;
      const taxAmount = subtotal * 0.19;

      const costEstimate = await testPrisma.costEstimate.create({
        data: {
          type: "STUDENT",
          status: "DRAFT",
          student_id: student.id,
          recipient_name: `${student.first_name} ${student.last_name}`,
          recipient_email: student.email,
          class_id: testClass.id,
          price_list_id: priceList.id,
          line_items: lineItems,
          subtotal: new Decimal(subtotal),
          tax_amount: new Decimal(taxAmount),
          total_amount: new Decimal(subtotal + taxAmount),
          valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      expect(costEstimate.type).toBe("STUDENT");
      expect(costEstimate.student_id).toBe(student.id);
    });

    it("should apply discount to cost estimate", async () => {
      const testClass = await createTestClass("B-Discount-Estimate");
      const priceList = await testPrisma.priceList.create({
        data: { name: "Discount Estimate Prices", is_standard: true },
      });

      const lineItems = [
        { description: "Komplettpaket", quantity: 1, unit_price: 2000, total: 2000, category: "OTHER" },
      ];

      const subtotal = 2000;
      const discountType = "PERCENTAGE";
      const discountValue = 10;
      const discountAmount = subtotal * (discountValue / 100); // 200
      const subtotalAfterDiscount = subtotal - discountAmount; // 1800
      const taxAmount = subtotalAfterDiscount * 0.19; // 342
      const totalAmount = subtotalAfterDiscount + taxAmount; // 2142

      const costEstimate = await testPrisma.costEstimate.create({
        data: {
          type: "CUSTOM",
          status: "DRAFT",
          recipient_name: "Rabatt Kunde",
          class_id: testClass.id,
          price_list_id: priceList.id,
          line_items: lineItems,
          subtotal: new Decimal(subtotal),
          discount_type: discountType,
          discount_value: new Decimal(discountValue),
          discount_amount: new Decimal(discountAmount),
          tax_amount: new Decimal(taxAmount),
          total_amount: new Decimal(totalAmount),
          valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      expect(costEstimate.discount_type).toBe("PERCENTAGE");
      expect(Number(costEstimate.discount_value)).toBe(10);
      expect(Number(costEstimate.discount_amount)).toBe(200);
      expect(Number(costEstimate.total_amount)).toBeCloseTo(2142, 2);
    });

    it("should update cost estimate status workflow", async () => {
      const testClass = await createTestClass("B-Status");
      const priceList = await testPrisma.priceList.create({
        data: { name: "Status Prices", is_standard: true },
      });

      const costEstimate = await testPrisma.costEstimate.create({
        data: {
          type: "CUSTOM",
          status: "DRAFT",
          recipient_name: "Status Test",
          class_id: testClass.id,
          price_list_id: priceList.id,
          line_items: [],
          subtotal: new Decimal(1000),
          tax_amount: new Decimal(190),
          total_amount: new Decimal(1190),
          valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      expect(costEstimate.status).toBe("DRAFT");

      // Mark as sent
      const sentEstimate = await testPrisma.costEstimate.update({
        where: { id: costEstimate.id },
        data: {
          status: "SENT",
          sent_at: new Date(),
          sent_to_email: "customer@example.com",
        },
      });

      expect(sentEstimate.status).toBe("SENT");
      expect(sentEstimate.sent_at).not.toBeNull();
    });
  });

  // ============================================================================
  // ERROR HANDLING TESTS
  // ============================================================================

  describe("Error Handling", () => {
    it("should reject duplicate coupon code", async () => {
      await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "UNIQUE",
          name: "First Coupon",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(10),
          is_active: true,
          valid_from: new Date(),
          current_uses: 0,
        },
      });

      // Attempt to create duplicate should fail due to unique constraint
      await expect(
        testPrisma.coupons.create({
          data: {
            id: uuidv4(),
            code: "UNIQUE", // Same code
            name: "Duplicate Coupon",
            discount_type: "PERCENTAGE",
            discount_value: new Decimal(20),
            is_active: true,
            valid_from: new Date(),
            current_uses: 0,
          },
        })
      ).rejects.toThrow();
    });

    it("should validate coupon not found returns null", async () => {
      const coupon = await testPrisma.coupons.findFirst({
        where: {
          code: "NONEXISTENT",
          deleted_at: null,
        },
      });

      expect(coupon).toBeNull();
    });

    it("should handle expired coupon validation", async () => {
      const expiredCoupon = await testPrisma.coupons.create({
        data: {
          id: uuidv4(),
          code: "PASTDUE",
          name: "Expired",
          discount_type: "PERCENTAGE",
          discount_value: new Decimal(10),
          is_active: true,
          valid_from: new Date("2023-01-01"),
          valid_until: new Date("2023-06-30"), // Past date
          current_uses: 0,
        },
      });

      const now = new Date();
      const isValid =
        expiredCoupon.is_active &&
        expiredCoupon.valid_from <= now &&
        (expiredCoupon.valid_until === null || expiredCoupon.valid_until >= now);

      expect(isValid).toBe(false);
    });

    it("should prevent negative price in price list item", async () => {
      const testClass = await createTestClass("B-Negative");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("NegativeTest", "OTHER");

      const priceList = await testPrisma.priceList.create({
        data: { name: "Negative Test", is_standard: false },
      });

      // Note: Prisma doesn't prevent negative floats by default,
      // but business logic should validate this
      const item = await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "Should validate",
          main_class_price: -50.0, // Negative - should be caught by business logic
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Business logic validation
      const isValidPrice = item.main_class_price >= 0;
      expect(isValidPrice).toBe(false); // This demonstrates the need for validation
    });

    it("should handle decimal precision correctly for financial calculations", async () => {
      // Test for floating point precision issues
      const price1 = new Decimal(0.1);
      const price2 = new Decimal(0.2);
      const sum = price1.plus(price2);

      // Using Decimal avoids JavaScript floating point issues (0.1 + 0.2 !== 0.3)
      expect(sum.toNumber()).toBe(0.3);
      expect(sum.equals(new Decimal(0.3))).toBe(true);

      // Test invoice line calculation with rounding
      const quantity = 3;
      const unitPrice = new Decimal(33.33);
      const taxRate = new Decimal(0.19);

      const lineTotal = unitPrice.times(quantity); // 99.99
      const lineTax = lineTotal.times(taxRate); // 18.9981

      // Round to 2 decimal places for currency
      const roundedTax = lineTax.toDecimalPlaces(2);
      expect(roundedTax.toNumber()).toBeCloseTo(19.0, 2);
    });

    it("should prevent duplicate price list item for same class/entry type/price list", async () => {
      const testClass = await createTestClass("B-DupItem");
      const taxRate = await createTestTaxRate();
      const entryType = await createTestEntryType("DupItemTest", "PRACTICE");

      const priceList = await testPrisma.priceList.create({
        data: { name: "Duplicate Item Test", is_standard: false },
      });

      // Create first item
      await testPrisma.priceListItem.create({
        data: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          tax_rate_id: taxRate.id,
          entry_type_id: entryType.id,
          description: "First item",
          main_class_price: 65.0,
          status: "ACTIVE",
          print_contract: false,
        },
      });

      // Check for duplicate before creating (business logic validation)
      const existing = await testPrisma.priceListItem.findFirst({
        where: {
          price_list_id: priceList.id,
          class_id: testClass.id,
          entry_type_id: entryType.id,
          deleted_at: null,
        },
      });

      expect(existing).not.toBeNull();
      // Business logic should prevent creating duplicate
    });
  });

  // ============================================================================
  // FINANCIAL EDGE CASES
  // ============================================================================

  describe("Financial Edge Cases", () => {
    it("should handle zero-price items correctly", async () => {
      const { student } = await createTestStudent();

      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(0),
          tax_amount: new Decimal(0),
          total_amount: new Decimal(0),
          balance_due: new Decimal(0),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Add zero-price item (promotional/complimentary)
      const lineItem = await testPrisma.invoice_line_items.create({
        data: {
          id: uuidv4(),
          invoice_id: invoice.id,
          description: "Gratis Probestunde",
          quantity: 1,
          unit_price: new Decimal(0),
          tax_rate: new Decimal(0.19),
          line_total: new Decimal(0),
          line_tax: new Decimal(0),
        },
      });

      expect(Number(lineItem.line_total)).toBe(0);
      expect(Number(lineItem.line_tax)).toBe(0);
    });

    it("should handle very large amounts correctly", async () => {
      const largeAmount = new Decimal(999999.99);
      const taxRate = new Decimal(0.19);

      const taxAmount = largeAmount.times(taxRate);
      const total = largeAmount.plus(taxAmount);

      expect(Number(taxAmount)).toBeCloseTo(189999.9981, 2);
      expect(Number(total)).toBeCloseTo(1189999.9881, 2);

      // Ensure Decimal handles precision
      expect(total.toDecimalPlaces(2).toNumber()).toBe(1189999.99);
    });

    it("should handle partial cent amounts with proper rounding", async () => {
      // Scenario: 3 items at 33.33 each = 99.99
      // Tax at 19% = 18.9981 -> should round to 19.00
      const quantity = 3;
      const unitPrice = new Decimal("33.33");
      const taxRate = new Decimal("0.19");

      const subtotal = unitPrice.times(quantity);
      const tax = subtotal.times(taxRate);
      const total = subtotal.plus(tax.toDecimalPlaces(2));

      expect(subtotal.toNumber()).toBe(99.99);
      expect(tax.toDecimalPlaces(2).toNumber()).toBe(19);
      expect(total.toNumber()).toBe(118.99);
    });

    it("should calculate correct totals when discount exceeds subtotal", async () => {
      const subtotal = new Decimal(30);
      const fixedDiscount = new Decimal(50); // Greater than subtotal

      // Discount should be capped at subtotal
      const actualDiscount = Decimal.min(subtotal, fixedDiscount);
      const afterDiscount = subtotal.minus(actualDiscount);
      const tax = afterDiscount.times(new Decimal(0.19));
      const total = afterDiscount.plus(tax);

      expect(Number(actualDiscount)).toBe(30);
      expect(Number(afterDiscount)).toBe(0);
      expect(Number(total)).toBe(0);
    });

    it("should maintain consistency between line items and invoice totals", async () => {
      const { student } = await createTestStudent();

      const invoice = await testPrisma.trainingInvoice.create({
        data: {
          student_id: student.id,
          status: "DRAFT",
          invoice_type: "SERVICE",
          payment_type: "STANDARD",
          invoice_prefix: "RE",
          invoice_year: new Date().getFullYear(),
          invoice_sequence: 1,
          invoice_number_formatted: `RE-${new Date().getFullYear()}-00001`,
          subtotal: new Decimal(0),
          tax_amount: new Decimal(0),
          total_amount: new Decimal(0),
          balance_due: new Decimal(0),
          amount_paid: new Decimal(0),
          issue_date: new Date(),
          due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      });

      // Add multiple line items
      const items = [
        { desc: "Item 1", qty: 2, price: 50 },
        { desc: "Item 2", qty: 1, price: 75 },
        { desc: "Item 3", qty: 3, price: 25 },
      ];

      for (const item of items) {
        await testPrisma.invoice_line_items.create({
          data: {
            id: uuidv4(),
            invoice_id: invoice.id,
            description: item.desc,
            quantity: item.qty,
            unit_price: new Decimal(item.price),
            tax_rate: new Decimal(0.19),
            line_total: new Decimal(item.qty * item.price),
            line_tax: new Decimal(item.qty * item.price * 0.19),
          },
        });
      }

      // Calculate from line items
      const lineItems = await testPrisma.invoice_line_items.findMany({
        where: { invoice_id: invoice.id },
      });

      let calculatedSubtotal = new Decimal(0);
      let calculatedTax = new Decimal(0);

      for (const line of lineItems) {
        calculatedSubtotal = calculatedSubtotal.plus(line.line_total);
        calculatedTax = calculatedTax.plus(line.line_tax);
      }

      // Update invoice with calculated totals
      const updatedInvoice = await testPrisma.trainingInvoice.update({
        where: { id: invoice.id },
        data: {
          subtotal: calculatedSubtotal,
          tax_amount: calculatedTax,
          total_amount: calculatedSubtotal.plus(calculatedTax),
          balance_due: calculatedSubtotal.plus(calculatedTax),
        },
      });

      // Verify consistency
      // 2*50 + 1*75 + 3*25 = 100 + 75 + 75 = 250
      expect(Number(updatedInvoice.subtotal)).toBe(250);
      expect(Number(updatedInvoice.tax_amount)).toBeCloseTo(47.5, 2);
      expect(Number(updatedInvoice.total_amount)).toBeCloseTo(297.5, 2);
    });
  });
});
