/**
 * Invoice Factory
 * Factory functions for creating invoice test data
 */

/**
 * Invoice status types
 */
export type InvoiceStatus = "DRAFT" | "SENT" | "PAID" | "OVERDUE" | "VOID" | "CREDIT_NOTE";

/**
 * Invoice line item
 */
export interface InvoiceLineItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  lesson_type?: string;
}

/**
 * Invoice data interface
 */
export interface InvoiceData {
  id: string;
  invoice_number: string;
  student_id: string;
  fahrschule_id: string;
  status: InvoiceStatus;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  due_date: Date;
  issued_date?: Date;
  paid_date?: Date;
  notes?: string;
  line_items: InvoiceLineItem[];
  created_at: Date;
  updated_at: Date;
}

/**
 * Invoice creation data (for API requests)
 */
export interface CreateInvoiceData {
  student_id: string;
  due_date: string;
  notes?: string;
  line_items: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    lesson_type?: string;
  }>;
}

/**
 * Create invoice test data
 */
export const createInvoiceData = (overrides: Partial<InvoiceData> = {}): InvoiceData => {
  const now = new Date();
  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + 30);
  const uniqueId = Date.now();

  const lineItems: InvoiceLineItem[] = [
    {
      id: `line-item-1-${uniqueId}`,
      invoice_id: `invoice-${uniqueId}`,
      description: "Fahrstunde (45 Min)",
      quantity: 5,
      unit_price: 50,
      total: 250,
      lesson_type: "NORMAL",
    },
    {
      id: `line-item-2-${uniqueId}`,
      invoice_id: `invoice-${uniqueId}`,
      description: "Autobahnfahrt (90 Min)",
      quantity: 1,
      unit_price: 90,
      total: 90,
      lesson_type: "AUTOBAHNFAHRT",
    },
  ];

  const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
  const taxRate = 19;
  const taxAmount = subtotal * (taxRate / 100);

  return {
    id: `invoice-${uniqueId}`,
    invoice_number: `INV-${uniqueId}`,
    student_id: "test-student-id",
    fahrschule_id: "test-fahrschule-id",
    status: "DRAFT",
    subtotal,
    tax_rate: taxRate,
    tax_amount: taxAmount,
    total: subtotal + taxAmount,
    due_date: dueDate,
    line_items: lineItems,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
};

/**
 * Create invoice request data (for POST requests)
 */
export const createInvoiceRequestData = (
  overrides: Partial<CreateInvoiceData> = {}
): CreateInvoiceData => {
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  return {
    student_id: "test-student-id",
    due_date: dueDate.toISOString(),
    notes: "Test invoice",
    line_items: [
      {
        description: "Fahrstunde (45 Min)",
        quantity: 5,
        unit_price: 50,
        lesson_type: "NORMAL",
      },
    ],
    ...overrides,
  };
};

/**
 * Create invoice with specific status
 */
export const createInvoiceWithStatus = (
  status: InvoiceStatus,
  overrides: Partial<InvoiceData> = {}
): InvoiceData => {
  const statusFields: Partial<InvoiceData> = {};

  switch (status) {
    case "SENT":
      statusFields.issued_date = new Date();
      break;
    case "PAID":
      statusFields.issued_date = new Date();
      statusFields.paid_date = new Date();
      break;
    case "OVERDUE":
      statusFields.issued_date = new Date();
      statusFields.due_date = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days ago
      break;
    case "VOID":
      statusFields.issued_date = new Date();
      break;
  }

  return createInvoiceData({
    status,
    ...statusFields,
    ...overrides,
  });
};

/**
 * Create multiple invoices
 */
export const createInvoiceList = (
  count: number,
  baseOverrides: Partial<InvoiceData> = {}
): InvoiceData[] => {
  return Array.from({ length: count }, (_, index) =>
    createInvoiceData({
      id: `invoice-${index + 1}`,
      invoice_number: `INV-${1000 + index}`,
      ...baseOverrides,
    })
  );
};
