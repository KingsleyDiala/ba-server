/**
 * Stripe Services
 * Centralizes Stripe payment integration functionality
 */

// Client & Configuration
export {
  getStripeClient,
  getStripeConfig,
  getPublishableKey,
  clearStripeClientCache,
  validateStripeEnabled,
  isTestMode,
  STRIPE_FEE_RATES,
  calculateStripeFee,
  calculatePaymentAmounts,
} from "./stripe-client.js";

// Customer Management
export {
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
} from "./stripe-customer-service.js";

// Payment Processing
export {
  createPaymentIntent,
  createTerminalPaymentIntent,
  createSetupIntent,
  syncSetupIntentPaymentMethod,
  createSepaSetupIntent,
  syncSepaSetupIntentPaymentMethod,
  createPaymentSheetParams,
  getPaymentIntentById,
  getPaymentIntentByStripeId,
  cancelPaymentIntent,
  updatePaymentIntentStatus,
  linkPaymentIntentToRecord,
  getPaymentIntentsForCustomer,
  getPaymentIntentsForStudent,
} from "./stripe-payment-service.js";

// Terminal / Tap to Pay
export {
  createConnectionToken,
  createTerminalLocation,
  listTerminalLocations,
  getTerminalLocation,
  deleteTerminalLocation,
  captureTerminalPayment,
  cancelTerminalPayment,
  getTerminalConfig,
} from "./stripe-terminal-service.js";

// Refunds
export {
  createRefund,
  getRefundById,
  getRefundByStripeId,
  getRefundsForPaymentIntent,
  getRecentRefunds,
  syncRefundStatus,
} from "./stripe-refund-service.js";

// Payment Links
export {
  createPayNowLink,
  createReusablePaymentLink,
  getCheckoutSession,
  linkCheckoutToPaymentIntent,
  expireCheckoutSession,
  deactivatePaymentLink,
} from "./stripe-payment-link-service.js";

// Webhook Handling
export {
  verifyWebhookSignature,
  processWebhookEvent,
  getUnprocessedEvents,
  retryWebhookEvent,
} from "./stripe-webhook-service.js";

// Default exports as namespace
import stripeClient from "./stripe-client.js";
import stripeCustomer from "./stripe-customer-service.js";
import stripePayment from "./stripe-payment-service.js";
import stripeTerminal from "./stripe-terminal-service.js";
import stripeRefund from "./stripe-refund-service.js";
import stripePaymentLink from "./stripe-payment-link-service.js";
import stripeWebhook from "./stripe-webhook-service.js";

export const stripeServices = {
  client: stripeClient,
  customer: stripeCustomer,
  payment: stripePayment,
  terminal: stripeTerminal,
  refund: stripeRefund,
  paymentLink: stripePaymentLink,
  webhook: stripeWebhook,
};

export default stripeServices;
