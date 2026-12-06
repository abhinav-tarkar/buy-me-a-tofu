/**
 * Provider-agnostic payment interfaces. To add a gateway (Stripe, PayPal,
 * Cashfree…), implement `PaymentProvider` and register it in registry.ts.
 */

export interface ProviderCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret?: string;
}

export interface CreateOrderInput {
  amountPaise: number;
  currency: "INR";
  reference: string;
  notes?: Record<string, string>;
}

export interface ProviderOrder {
  orderId: string;
  amountPaise: number;
  currency: string;
}

export type ProviderPaymentStatus = "created" | "authorized" | "captured" | "failed" | "refunded";

export interface ProviderPayment {
  paymentId: string;
  orderId: string | null;
  amountPaise: number;
  currency: string;
  status: ProviderPaymentStatus;
  method?: string;
  amountRefundedPaise?: number;
}

/** Normalised webhook event. */
export type PaymentEvent =
  | { kind: "payment_captured"; eventId: string; orderId: string; paymentId: string; amountPaise: number; currency: string }
  | { kind: "payment_failed"; eventId: string; orderId: string; paymentId: string; reason?: string }
  | { kind: "refunded"; eventId: string; paymentId: string; amountPaise: number; fullyRefunded: boolean }
  | { kind: "ignored"; eventId: string; type: string };

export interface PaymentProvider {
  readonly id: string;
  createOrder(creds: ProviderCredentials, input: CreateOrderInput): Promise<ProviderOrder>;
  verifyCheckoutSignature(creds: ProviderCredentials, orderId: string, paymentId: string, signature: string): Promise<boolean>;
  fetchPayment(creds: ProviderCredentials, paymentId: string): Promise<ProviderPayment>;
  verifyWebhookSignature(webhookSecret: string, rawBody: string, signature: string): Promise<boolean>;
  parseWebhook(rawBody: string, eventIdHeader: string | null): PaymentEvent;
  testCredentials(creds: ProviderCredentials): Promise<boolean>;
}

export class PaymentProviderError extends Error {
  constructor(message: string, readonly status?: number, readonly retryable = false) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
