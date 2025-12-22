# 🔄 Frontend Payment System Migration Guide

**Date:** December 21, 2025  
**Backend Version:** Payment System v2.0  
**Migration Priority:** High - Breaking Changes

---

## 📋 Executive Summary

We have completed a comprehensive redesign of the payment system on the backend. This migration replaces the legacy `Order`, `Ticket`, and `TrainingPayment` models with a unified, flexible `CreditTransaction` ledger system.

**This guide is organized by priority. We recommend tackling one section at a time so the team can keep up with the changes without feeling overwhelmed.**

---

## ⚠️ BREAKING CHANGES - Immediate Action Required

### Removed Endpoints (No Longer Available)

| Endpoint                                           | Status      | Notes                   |
| -------------------------------------------------- | ----------- | ----------------------- |
| `GET/POST/PUT/DELETE /api/v1/fahrschule/tickets/*` | **DELETED** | Entire endpoint removed |
| Any reference to `Order` model                     | **DELETED** | Model no longer exists  |
| Any reference to `TrainingPayment` model           | **DELETED** | Model no longer exists  |

### Removed Data Fields from Student

The following fields no longer exist on the `Student` model responses:

- `student.orders` - Removed
- `student.tickets` - Removed
- `student.payments` (TrainingPayment) - Removed

**Replaced with:**

- `student.credit_transactions` - Contains all payment activity
- `student.balance` - Current credit balance (Decimal)
- `student.booking_restricted` - Boolean indicating if booking is blocked
- `student.restriction_reason` - Reason for restriction (if any)

---

## 🏗️ Phase 1: Core Payment Types & Enums (Start Here)

Before implementing any API calls, ensure your TypeScript types are updated with the new enums and models.

### New Enums

#### `CreditTransactionType`

Represents the type of credit transaction:

```
TOP_UP       - Money added to student's balance (payment received)
DEDUCTION    - Money charged for services (driving lessons, exams, etc.)
ADJUSTMENT   - Manual balance adjustment by admin
REFUND       - Refund of a previous transaction
```

#### `InvoiceType`

Categorizes invoices:

```
ADVANCE_PAYMENT  - Payment received in advance (Vorauszahlung)
SERVICE          - Standard service invoice (Rechnung)
CREDIT_NOTE      - Credit memo/reversal (Gutschrift)
STATEMENT        - Monthly statement summary (Kontoauszug)
```

#### `InvoiceStatus`

Invoice lifecycle states:

```
DRAFT     - Invoice created but not sent
SENT      - Invoice sent to student/benefactor
PAID      - Invoice fully paid
OVERDUE   - Past due date, not fully paid
VOID      - Cancelled/voided invoice
```

#### `CoverageCategory`

What type of training expense this is for:

```
THEORY        - Theory lessons
PRACTICE      - Practical driving lessons
SPECIAL_TRIP  - Special drives (Autobahn, night, rural)
FEE           - Administrative fees
EXAM          - Exam fees
MATERIAL      - Learning materials
ALL           - Covers all categories
```

#### `CoverageType`

How a benefactor covers student expenses:

```
FULL               - 100% coverage
PERCENTAGE         - Percentage-based (e.g., 80%)
FIXED_AMOUNT       - Fixed monthly/total amount
CATEGORY_SPECIFIC  - Different rules per category
```

#### `ReminderType`

Payment reminder escalation levels:

```
FIRST_REMINDER   - 7 days after due date
SECOND_REMINDER  - 14 days after due date
THIRD_REMINDER   - 21 days after due date
FINAL_NOTICE     - 30 days - booking restriction applied
```

#### `DiscountType`

Coupon discount calculation method:

```
PERCENTAGE    - Percentage discount (e.g., 10%)
FIXED_AMOUNT  - Fixed amount discount (e.g., €50)
```

---

## 🏗️ Phase 2: Payment API Endpoints

These are the new core payment endpoints. Start integrating these first as they are foundational.

### Base URL: `/api/v1/fahrschule/payments`

---

### 2.1 Get Student Balance

**Endpoint:** `GET /payments/students/:studentId/balance`

**Purpose:** Retrieve the current credit balance for a student.

**Response:**

```
{
  success: boolean
  data: {
    balance: number  // Positive = credit, Negative = owes money
  }
}
```

**Notes:**

- Balance is stored as a Decimal but returned as a number
- Positive balance means the student has prepaid credit
- Negative balance means the student owes money
- Students are blocked from booking when balance exceeds -€500 (CREDIT_LIMIT)

---

### 2.2 Check Booking Eligibility

**Endpoint:** `GET /payments/students/:studentId/can-book`

**Purpose:** Check if a student is allowed to make new bookings.

**Response:**

```
{
  success: boolean
  data: {
    canBook: boolean
    reason?: string        // Only present if canBook is false
    balance: number        // Current balance
  }
}
```

**Use Case:**

- Call this before allowing a student to book a new appointment
- Display the `reason` to the user if booking is blocked

---

### 2.3 Get Student Transactions

**Endpoint:** `GET /payments/students/:studentId/transactions`

**Purpose:** Retrieve paginated transaction history for a student.

**Query Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| page | number | No | Page number (default: 1) |
| limit | number | No | Items per page (default: 20) |
| type | CreditTransactionType | No | Filter by transaction type |
| startDate | ISO date string | No | Filter from date |
| endDate | ISO date string | No | Filter to date |

**Response:**

```
{
  success: boolean
  data: {
    transactions: CreditTransaction[]
    total: number
  }
}
```

**CreditTransaction Object:**

```
{
  id: string
  student_id: string | null
  amount: number              // Positive for credits, negative for debits
  type: CreditTransactionType
  description: string | null
  created_at: string (ISO)
  date: string (ISO) | null

  // Payment gateway info (when applicable)
  gateway_reference: string | null
  gateway_provider: string | null

  // Refund info (when type is REFUND)
  refund_reason: string | null
  original_transaction_id: string | null

  // Relationships (included in response)
  invoice: TrainingInvoice | null
  benefactor: Benefactor | null
  student: Student | null
  original_transaction: CreditTransaction | null
  refund_transactions: CreditTransaction[]
}
```

---

### 2.4 Create Top-Up (Add Credit)

**Endpoint:** `POST /payments/students/:studentId/top-up`

**Purpose:** Record a payment received from student (adds to their balance).

**Request Body:**

```
{
  amount: number              // REQUIRED - Must be positive
  description?: string        // Optional - Max 500 chars
  gateway_provider?: string   // Optional - e.g., "PayPal", "Stripe", "Cash"
  gateway_reference?: string  // Optional - External payment ID
}
```

**Validation Rules:**

- `amount` is required and must be a positive number
- `description` max 500 characters
- `gateway_provider` max 50 characters
- `gateway_reference` max 100 characters

**Response:**

```
{
  success: boolean
  message: string             // Localized success message
  data: CreditTransaction
}
```

**Business Logic:**

- Creates a TOP_UP transaction
- Automatically increments student balance
- Auto-applies to oldest unpaid invoices (FIFO)
- May clear booking restrictions if balance improves sufficiently

---

### 2.5 Create Deduction (Charge Student)

**Endpoint:** `POST /payments/students/:studentId/deduct`

**Purpose:** Record a charge for services rendered.

**Request Body:**

```
{
  amount: number              // REQUIRED - Must be positive
  description?: string        // Optional - Service description
  invoice_id?: string         // Optional - Link to invoice
}
```

**Response:**

```
{
  success: boolean
  message: string
  data: CreditTransaction
}
```

**Business Logic:**

- Creates a DEDUCTION transaction (stored as negative amount)
- Decrements student balance
- Can check benefactor coverage if enabled

---

### 2.6 Create Refund

**Endpoint:** `POST /payments/transactions/:transactionId/refund`

**Purpose:** Refund a previous transaction (full or partial).

**Request Body:**

```
{
  amount: number              // REQUIRED - Must be positive, cannot exceed original
  reason?: string             // Optional - Reason for refund, max 500 chars
}
```

**Response:**

```
{
  success: boolean
  message: string
  data: CreditTransaction     // The new refund transaction
}
```

**Business Logic:**

- Creates a REFUND transaction linked to original
- Validates amount doesn't exceed original transaction
- Prevents double-refunding
- Restores student balance

---

### 2.7 Record Invoice Payment

**Endpoint:** `POST /payments/invoices/:invoiceId/pay`

**Purpose:** Record a payment made against a specific invoice.

**Request Body:**

```
{
  amount: number              // REQUIRED - Must be positive
  gateway_provider?: string   // Optional
  gateway_reference?: string  // Optional
}
```

**Response:**

```
{
  success: boolean
  message: string
  data: {
    invoice: TrainingInvoice
    transaction: CreditTransaction
  }
}
```

**Business Logic:**

- Updates invoice's `amount_paid` and `balance_due`
- Sets invoice status to PAID when fully paid
- Creates corresponding credit transaction

---

## 🏗️ Phase 3: Coupon System

A new discount/coupon system has been implemented.

### Base URL: `/api/v1/fahrschule/coupons`

---

### 3.1 List All Coupons

**Endpoint:** `GET /coupons`

**Response:**

```
{
  success: boolean
  data: Coupon[]
}
```

**Coupon Object:**

```
{
  id: string
  code: string                        // Unique coupon code (uppercase)
  name: string                        // Display name
  description: string | null

  // Discount configuration
  discount_type: DiscountType         // "PERCENTAGE" or "FIXED_AMOUNT"
  discount_value: number              // The discount (10 for 10% or €10)

  // Restrictions
  applicable_categories: CoverageCategory[]  // Empty = all
  class_ids: string[]                 // Empty = all classes
  min_purchase_amount: number | null  // Minimum order value
  max_discount_amount: number | null  // Cap on discount amount

  // Usage limits
  max_uses: number | null             // Total uses (null = unlimited)
  max_uses_per_student: number | null // Per student (null = unlimited)
  current_uses: number                // Times used so far

  // Validity period
  valid_from: string (ISO)
  valid_until: string (ISO) | null    // Null = no expiry
  is_active: boolean

  // Relationships
  redemptions: CouponRedemption[]
}
```

---

### 3.2 Get Coupon by ID

**Endpoint:** `GET /coupons/:id`

---

### 3.3 Get Coupon by Code

**Endpoint:** `GET /coupons/code/:code`

**Use Case:** When student enters a coupon code, look it up by code rather than ID.

---

### 3.4 Create Coupon (Admin)

**Endpoint:** `POST /coupons`

**Request Body:**

```
{
  code: string                        // REQUIRED - 3-50 chars
  name: string                        // REQUIRED - 1-100 chars
  description?: string                // Optional - max 500 chars
  discount_type: DiscountType         // REQUIRED
  discount_value: number              // REQUIRED - must be positive
  max_discount_amount?: number        // Optional
  min_purchase_amount?: number        // Optional
  valid_from?: string (ISO)           // Optional - defaults to now
  valid_until?: string (ISO)          // Optional - null = no expiry
  max_uses?: number                   // Optional
  max_uses_per_student?: number       // Optional
  applicable_categories?: CoverageCategory[]  // Optional
  is_active?: boolean                 // Optional - default true
}
```

---

### 3.5 Update Coupon (Admin)

**Endpoint:** `PUT /coupons/:id`

**Request Body:** Same as create, all fields optional.

---

### 3.6 Delete Coupon (Admin)

**Endpoint:** `DELETE /coupons/:id`

Soft delete - sets `deleted_at` timestamp.

---

### 3.7 Validate Coupon

**Endpoint:** `POST /coupons/validate`

**Purpose:** Check if a coupon is valid for a specific student and purchase.

**Request Body:**

```
{
  code: string                        // REQUIRED - The coupon code
  student_id: string                  // REQUIRED
  purchase_amount?: number            // Optional - For min purchase check
  category?: CoverageCategory         // Optional - For category restrictions
}
```

**Response (Valid):**

```
{
  success: true
  valid: true
  message: string
  data: {
    discount_amount: number           // Calculated discount
    coupon: Coupon
  }
}
```

**Response (Invalid):**

```
{
  success: false
  valid: false
  message: string                     // Reason why invalid
}
```

**Validation Checks:**

- Coupon exists and is active
- Within validity period
- Not at max uses
- Student hasn't exceeded their personal limit
- Meets minimum purchase amount
- Category is applicable

---

### 3.8 Redeem Coupon

**Endpoint:** `POST /coupons/redeem`

**Purpose:** Record that a coupon has been used.

**Request Body:**

```
{
  coupon_id: string                   // REQUIRED
  student_id: string                  // REQUIRED
  transaction_id: string              // REQUIRED - The transaction it was applied to
  discount_applied: number            // REQUIRED - Amount discounted
}
```

---

## 🏗️ Phase 4: Invoice Line Items

Invoices now support itemized line items for detailed billing.

### Base URLs:

- `/api/v1/fahrschule/invoices/:invoiceId/line-items` (nested)
- `/api/v1/fahrschule/invoice-line-items` (direct)

---

### 4.1 Get Line Items for Invoice

**Endpoint:** `GET /invoices/:invoiceId/line-items`

**Response:**

```
{
  success: boolean
  data: InvoiceLineItem[]
}
```

**InvoiceLineItem Object:**

```
{
  id: string
  invoice_id: string
  description: string                 // What is being charged
  category: CoverageCategory          // Type of expense
  quantity: number                    // Default 1
  unit_price: number                  // Price per unit
  tax_rate: number                    // Default 0.19 (19%)
  line_total: number                  // quantity * unit_price
  line_tax: number                    // line_total * tax_rate

  // Context (what generated this charge)
  appointment_id: string | null
  price_list_item_id: string | null
  class_id: string | null

  // Coupon discount
  coupon_id: string | null
  discount_amount: number | null

  created_at: string (ISO)
  updated_at: string (ISO) | null
}
```

---

### 4.2 Create Line Item

**Endpoint:** `POST /invoices/:invoiceId/line-items`

**Request Body:**

```
{
  description: string                 // REQUIRED
  quantity?: number                   // Optional - default 1
  unit_price: number                  // REQUIRED
  tax_rate?: number                   // Optional - default 0.19
  category?: CoverageCategory         // Optional - default ALL
  appointment_id?: string
  price_list_item_id?: string
  class_id?: string
  coupon_id?: string
  discount_amount?: number
}
```

---

### 4.3 Get Single Line Item

**Endpoint:** `GET /invoice-line-items/:id`

---

### 4.4 Update Line Item

**Endpoint:** `PUT /invoice-line-items/:id`

---

### 4.5 Delete Line Item

**Endpoint:** `DELETE /invoice-line-items/:id`

---

## 🏗️ Phase 5: Payment Reminders

Automated payment reminder system for overdue invoices.

### Base URLs:

- `/api/v1/fahrschule/invoices/:invoiceId/reminders` (per invoice)
- `/api/v1/fahrschule/payment-reminders` (system-wide)
- `/api/v1/fahrschule/students/:studentId/clear-restriction` (manage restrictions)

---

### 5.1 Get Reminders for Invoice

**Endpoint:** `GET /invoices/:invoiceId/reminders`

**Response:**

```
{
  success: boolean
  data: PaymentReminder[]
}
```

**PaymentReminder Object:**

```
{
  id: string
  invoice_id: string
  student_id: string | null
  benefactor_id: string | null        // If sent to benefactor

  reminder_type: ReminderType         // FIRST_REMINDER, etc.
  sent_at: string (ISO)
  sent_to_email: string

  email_sent: boolean
  email_error: string | null

  booking_restricted: boolean         // True for FINAL_NOTICE
  restriction_applied_at: string | null
  restriction_lifted_at: string | null
}
```

---

### 5.2 Create Reminder Manually

**Endpoint:** `POST /invoices/:invoiceId/reminders`

**Request Body:**

```
{
  reminder_type: ReminderType         // REQUIRED
}
```

---

### 5.3 Get Overdue Invoices Needing Reminders (Admin)

**Endpoint:** `GET /payment-reminders/overdue`

Returns list of invoices that are overdue and need reminder processing.

---

### 5.4 Process All Reminders (Cron/Admin)

**Endpoint:** `POST /payment-reminders/process`

Processes all overdue invoices and sends appropriate reminders.

---

### 5.5 Clear Booking Restriction (Admin)

**Endpoint:** `POST /students/:studentId/clear-restriction`

Manually clears a student's booking restriction (e.g., after payment arrangement).

---

## 🏗️ Phase 6: Benefactor Configuration

Configure how multiple benefactors can cover student expenses.

### Base URLs:

- `/api/v1/fahrschule/students/:studentId/benefactor-configs`
- `/api/v1/fahrschule/benefactor-configs`

---

### 6.1 Get Benefactor Configs for Student

**Endpoint:** `GET /students/:studentId/benefactor-configs`

**Response:**

```
{
  success: boolean
  data: StudentBenefactorConfig[]
}
```

**StudentBenefactorConfig Object:**

```
{
  id: string
  student_id: string
  benefactor_id: string

  // Coverage rules
  coverage_type: CoverageType         // FULL, PERCENTAGE, etc.
  coverage_percentage: number | null  // For PERCENTAGE type
  fixed_amount: number | null         // For FIXED_AMOUNT type
  max_amount: number | null           // Maximum to cover

  // Category-specific rules
  category_rules: object | null       // e.g., { "THEORY": 100, "PRACTICE": 80 }

  // Priority (lower = first to be charged)
  priority: number

  // Validity
  valid_from: string (ISO)
  valid_until: string | null
  is_active: boolean

  // Tracking
  total_covered: number               // Total amount covered so far

  // Relationships
  student: Student
  benefactor: Benefactor
}
```

---

### 6.2 Create Benefactor Config

**Endpoint:** `POST /students/:studentId/benefactor-configs`

**Request Body:**

```
{
  benefactor_id: string               // REQUIRED
  coverage_type: CoverageType         // REQUIRED
  coverage_percentage?: number        // Required if PERCENTAGE
  fixed_amount?: number               // Required if FIXED_AMOUNT
  max_amount?: number
  category_rules?: object
  priority?: number                   // Default 1
  valid_from?: string (ISO)
  valid_until?: string (ISO)
  is_active?: boolean                 // Default true
}
```

---

### 6.3 Calculate Coverage

**Endpoint:** `POST /students/:studentId/calculate-coverage`

**Purpose:** Calculate how benefactors would split a charge.

**Request Body:**

```
{
  line_item: {
    amount: number
    category?: CoverageCategory
  }
}
```

**Response:**

```
{
  success: boolean
  data: [
    {
      benefactorId: string
      benefactorName: string
      amount: number                  // Amount this benefactor covers
      reason: string                  // Why/how calculated
    }
  ]
}
```

---

## 📊 Updated TrainingInvoice Model

The invoice model has been enhanced:

```
{
  id: string
  invoice_number: number              // Auto-incrementing
  issue_date: string (ISO)
  due_date: string (ISO)
  student_id: string | null
  benefactor_id: string | null
  status: InvoiceStatus
  payment_type: PaymentType
  note: string | null

  // NEW: Invoice type categorization
  invoice_type: InvoiceType           // SERVICE, ADVANCE_PAYMENT, etc.

  // NEW: Itemized totals
  subtotal: number | null             // Sum of line_total
  tax_amount: number | null           // Sum of line_tax
  total_amount: number | null         // subtotal + tax_amount
  amount_paid: number | null          // How much has been paid
  balance_due: number | null          // total_amount - amount_paid
  paid_at: string | null              // When fully paid

  // Relationships
  line_items: InvoiceLineItem[]       // NEW
  credit_transactions: CreditTransaction[]
  payment_reminders: PaymentReminder[] // NEW
  student: Student | null
  benefactor: Benefactor | null
  file: File | null
}
```

---

## 💡 Recommendations (Suggestions Only)

These are our suggestions based on the architecture. You may choose a different approach if it better suits your needs.

### 1. Start with Balance Display

The simplest integration is displaying the student balance. This gives immediate visibility into the new system without complex changes.

### 2. Update Student Profile/Dashboard

Replace any `tickets`, `orders`, or `payments` displays with `credit_transactions`. The transaction list provides a complete history.

### 3. Implement Booking Check

Before allowing any booking, call `/can-book` to verify the student isn't restricted. Show a friendly message if they are.

### 4. Build Top-Up Flow

If you have a payment form, integrate the top-up endpoint. This is how all incoming payments should be recorded.

### 5. Consider Feature Flags

If you want to roll out gradually, use feature flags to switch between old and new payment displays.

### 6. Error Handling

All endpoints return consistent error responses:

```
{
  success: false
  message: string           // Localized error message
  errors?: ZodError[]       // Validation errors (if applicable)
}
```

### 7. Localization

Error messages and success messages support `en` and `de` localization via the `Accept-Language` header or cookie.

---

## ❓ Questions or Issues?

If anything is unclear or you encounter issues with the API, please reach out to the backend team. We're happy to clarify or adjust responses to better suit frontend needs.

---

**Remember:** Take it one phase at a time. There's no rush to implement everything at once. Phases 1-3 (Types, Core Payments, Coupons) are the most important. Phases 4-6 can come later as needed.
