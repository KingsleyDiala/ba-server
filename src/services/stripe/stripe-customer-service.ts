/**
 * Stripe Customer Service
 * Handles customer creation and management in Stripe
 * Links Stripe customers to Students and Benefactors
 */

import type Stripe from "stripe";
import prisma from "../../prismaClient.js";
import { getStripeClient, validateStripeEnabled } from "./stripe-client.js";
import { AppError } from "../../middleware/appError.js";

// ============================================================
// Types
// ============================================================

interface CustomerWithEntity {
  id: string;
  stripe_customer_id: string;
  student_id: string | null;
  benefactor_id: string | null;
  email: string | null;
  name: string | null;
  default_payment_method_id: string | null;
}

// ============================================================
// Customer CRUD Operations
// ============================================================

/**
 * Gets or creates a Stripe customer for a student
 * Uses get-or-create pattern to avoid duplicates
 */
export async function getOrCreateCustomerForStudent(
  studentId: string
): Promise<CustomerWithEntity> {
  await validateStripeEnabled();

  // Check if customer already exists
  const existingCustomer = await prisma.stripeCustomer.findUnique({
    where: { student_id: studentId },
  });

  if (existingCustomer) {
    return existingCustomer;
  }

  // Get student details
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      telephone: true,
    },
  });

  if (!student) {
    throw new AppError("Student not found", 404);
  }

  // Create customer in Stripe
  const stripe = await getStripeClient();
  const stripeCustomer = await stripe.customers.create({
    email: student.email,
    name: `${student.first_name} ${student.last_name}`,
    phone: student.telephone || undefined,
    metadata: {
      entity_type: "student",
      entity_id: student.id,
      source: "babm",
    },
  });

  // Save customer link in database
  const newCustomer = await prisma.stripeCustomer.create({
    data: {
      stripe_customer_id: stripeCustomer.id,
      student_id: student.id,
      email: student.email,
      name: `${student.first_name} ${student.last_name}`,
    },
  });

  return newCustomer;
}

/**
 * Gets or creates a Stripe customer for a benefactor
 * Uses get-or-create pattern to avoid duplicates
 */
export async function getOrCreateCustomerForBenefactor(
  benefactorId: string
): Promise<CustomerWithEntity> {
  await validateStripeEnabled();

  // Check if customer already exists
  const existingCustomer = await prisma.stripeCustomer.findUnique({
    where: { benefactor_id: benefactorId },
  });

  if (existingCustomer) {
    return existingCustomer;
  }

  // Get benefactor details
  const benefactor = await prisma.benefactor.findUnique({
    where: { id: benefactorId },
    select: {
      id: true,
      name: true,
      email: true,
      telephone: true,
      contact_person: true,
    },
  });

  if (!benefactor) {
    throw new AppError("Benefactor not found", 404);
  }

  // Create customer in Stripe
  const stripe = await getStripeClient();
  const customerName = benefactor.contact_person || benefactor.name;
  const stripeCustomer = await stripe.customers.create({
    email: benefactor.email,
    name: customerName,
    phone: benefactor.telephone || undefined,
    metadata: {
      entity_type: "benefactor",
      entity_id: benefactor.id,
      company_name: benefactor.name,
      source: "babm",
    },
  });

  // Save customer link in database
  const newCustomer = await prisma.stripeCustomer.create({
    data: {
      stripe_customer_id: stripeCustomer.id,
      benefactor_id: benefactor.id,
      email: benefactor.email,
      name: customerName,
    },
  });

  return newCustomer;
}

/**
 * Gets a Stripe customer by our internal ID
 */
export async function getCustomerById(customerId: string): Promise<CustomerWithEntity | null> {
  return prisma.stripeCustomer.findUnique({
    where: { id: customerId },
  });
}

/**
 * Gets a Stripe customer by Stripe's customer ID
 */
export async function getCustomerByStripeId(
  stripeCustomerId: string
): Promise<CustomerWithEntity | null> {
  return prisma.stripeCustomer.findUnique({
    where: { stripe_customer_id: stripeCustomerId },
  });
}

/**
 * Gets the Stripe customer for a student
 */
export async function getCustomerForStudent(studentId: string): Promise<CustomerWithEntity | null> {
  return prisma.stripeCustomer.findUnique({
    where: { student_id: studentId },
  });
}

/**
 * Gets the Stripe customer for a benefactor
 */
export async function getCustomerForBenefactor(
  benefactorId: string
): Promise<CustomerWithEntity | null> {
  return prisma.stripeCustomer.findUnique({
    where: { benefactor_id: benefactorId },
  });
}

/**
 * Updates the default payment method for a customer
 */
export async function updateDefaultPaymentMethod(
  customerId: string,
  paymentMethodId: string
): Promise<CustomerWithEntity> {
  await validateStripeEnabled();

  const customer = await prisma.stripeCustomer.findUnique({
    where: { id: customerId },
  });

  if (!customer) {
    throw new AppError("Customer not found", 404);
  }

  // Update in Stripe
  const stripe = await getStripeClient();
  await stripe.customers.update(customer.stripe_customer_id, {
    invoice_settings: {
      default_payment_method: paymentMethodId,
    },
  });

  // Update in our database
  return prisma.stripeCustomer.update({
    where: { id: customerId },
    data: {
      default_payment_method_id: paymentMethodId,
    },
  });
}

/**
 * Syncs customer information from our database to Stripe
 * Useful when student/benefactor details are updated
 */
export async function syncCustomerToStripe(customerId: string): Promise<CustomerWithEntity> {
  await validateStripeEnabled();

  const customer = await prisma.stripeCustomer.findUnique({
    where: { id: customerId },
    include: {
      student: {
        select: {
          first_name: true,
          last_name: true,
          email: true,
          telephone: true,
        },
      },
      benefactor: {
        select: {
          name: true,
          email: true,
          telephone: true,
          contact_person: true,
        },
      },
    },
  });

  if (!customer) {
    throw new AppError("Customer not found", 404);
  }

  const stripe = await getStripeClient();

  let updateData: Stripe.CustomerUpdateParams;
  let newName: string;
  let newEmail: string;

  if (customer.student) {
    newName = `${customer.student.first_name} ${customer.student.last_name}`;
    newEmail = customer.student.email;
    updateData = {
      email: customer.student.email,
      name: newName,
      phone: customer.student.telephone || undefined,
    };
  } else if (customer.benefactor) {
    newName = customer.benefactor.contact_person || customer.benefactor.name;
    newEmail = customer.benefactor.email;
    updateData = {
      email: customer.benefactor.email,
      name: newName,
      phone: customer.benefactor.telephone || undefined,
    };
  } else {
    throw new AppError("Customer has no linked entity", 500);
  }

  // Update in Stripe
  await stripe.customers.update(customer.stripe_customer_id, updateData);

  // Update our local cache
  return prisma.stripeCustomer.update({
    where: { id: customerId },
    data: {
      email: newEmail,
      name: newName,
    },
  });
}

/**
 * Retrieves customer details from Stripe
 */
export async function getStripeCustomerDetails(customerId: string): Promise<Stripe.Customer> {
  await validateStripeEnabled();

  const customer = await prisma.stripeCustomer.findUnique({
    where: { id: customerId },
  });

  if (!customer) {
    throw new AppError("Customer not found", 404);
  }

  const stripe = await getStripeClient();
  const stripeCustomer = await stripe.customers.retrieve(customer.stripe_customer_id);

  if (stripeCustomer.deleted) {
    throw new AppError("Customer has been deleted in Stripe", 410);
  }

  return stripeCustomer as Stripe.Customer;
}

/**
 * Deletes a Stripe customer (soft delete in our DB, hard delete in Stripe)
 * Use with caution - this will remove all saved payment methods
 */
export async function deleteCustomer(customerId: string): Promise<void> {
  await validateStripeEnabled();

  const customer = await prisma.stripeCustomer.findUnique({
    where: { id: customerId },
  });

  if (!customer) {
    throw new AppError("Customer not found", 404);
  }

  const stripe = await getStripeClient();

  try {
    // Delete from Stripe
    await stripe.customers.del(customer.stripe_customer_id);
  } catch (error) {
    // Ignore if already deleted in Stripe
    const stripeError = error as Stripe.errors.StripeError;
    if (stripeError.code !== "resource_missing") {
      throw error;
    }
  }

  // Delete from our database (cascade will remove payment methods)
  await prisma.stripeCustomer.delete({
    where: { id: customerId },
  });
}

export default {
  getOrCreateCustomerForStudent,
  getOrCreateCustomerForBenefactor,
  getCustomerById,
  getCustomerByStripeId,
  getCustomerForStudent,
  getCustomerForBenefactor,
  updateDefaultPaymentMethod,
  syncCustomerToStripe,
  getStripeCustomerDetails,
  deleteCustomer,
};
