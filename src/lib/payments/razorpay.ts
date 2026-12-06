import { hmacSha256Hex, timingSafeEqual } from "@/lib/security/crypto";
import { RetryableError, withRetry } from "@/lib/retry";
import {
  PaymentProviderError,
  type PaymentEvent,
  type PaymentProvider,
  type ProviderCredentials,
  type ProviderPayment,
  type ProviderPaymentStatus,
} from "./types";

const API = "https://api.razorpay.com/v1";
const TIMEOUT_MS = 10_000;

function basicAuth(creds: ProviderCredentials): string {
  return `Basic ${btoa(`${creds.keyId}:${creds.keySecret}`)}`;
}

async function request<T>(creds: ProviderCredentials, path: string, init: RequestInit = {}): Promise<T> {
  return withRetry(
    async () => {
      let res: Response;
      try {
        res = await fetch(`${API}${path}`, {
          ...init,
          headers: { Authorization: basicAuth(creds), "Content-Type": "application/json", ...(init.headers ?? {}) },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
      } catch (error) {
        // Network failure / timeout: safe to retry for idempotent calls.
        throw new RetryableError(`Razorpay network error: ${(error as Error).message}`);
      }
      if (res.status >= 500 || res.status === 429) {
        throw new RetryableError(`Razorpay ${res.status}`);
      }
      if (!res.ok) {
        let description = res.statusText;
        try {
          const body = (await res.json()) as { error?: { description?: string } };
          description = body.error?.description ?? description;
        } catch {
          /* ignore */
        }
        throw new PaymentProviderError(`Razorpay ${res.status}: ${description}`, res.status);
      }
      return (await res.json()) as T;
    },
    { retries: init.method === "POST" ? 1 : 3 },
  );
}

interface RazorpayPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  amount_refunded?: number;
  error_description?: string | null;
}

function mapStatus(status: string): ProviderPaymentStatus {
  switch (status) {
    case "created":
    case "authorized":
    case "captured":
    case "failed":
    case "refunded":
      return status;
    default:
      return "created";
  }
}

export const razorpayProvider: PaymentProvider = {
  id: "razorpay",

  async createOrder(creds, input) {
    // Order creation is protected by our own idempotency key + the unique
    // `receipt` (our reference), so a retried POST cannot double-charge.
    const order = await request<{ id: string; amount: number; currency: string }>(creds, "/orders", {
      method: "POST",
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.reference,
        notes: { reference: input.reference, ...(input.notes ?? {}) },
      }),
    });
    return { orderId: order.id, amountPaise: order.amount, currency: order.currency };
  },

  async verifyCheckoutSignature(creds, orderId, paymentId, signature) {
    const expected = await hmacSha256Hex(creds.keySecret, `${orderId}|${paymentId}`);
    return timingSafeEqual(expected, signature);
  },

  async fetchPayment(creds, paymentId): Promise<ProviderPayment> {
    if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new PaymentProviderError("Invalid payment id");
    const p = await request<RazorpayPayment>(creds, `/payments/${encodeURIComponent(paymentId)}`);
    return {
      paymentId: p.id,
      orderId: p.order_id,
      amountPaise: p.amount,
      currency: p.currency,
      status: mapStatus(p.status),
      method: p.method,
      amountRefundedPaise: p.amount_refunded,
    };
  },

  async verifyWebhookSignature(webhookSecret, rawBody, signature) {
    if (!signature || !/^[a-f0-9]{64}$/.test(signature)) return false;
    const expected = await hmacSha256Hex(webhookSecret, rawBody);
    return timingSafeEqual(expected, signature);
  },

  parseWebhook(rawBody, eventIdHeader): PaymentEvent {
    const body = JSON.parse(rawBody) as {
      event?: string;
      id?: string;
      payload?: {
        payment?: { entity?: RazorpayPayment };
        order?: { entity?: { id: string; amount: number; amount_paid?: number; currency: string } };
        refund?: { entity?: { id: string; payment_id: string; amount: number } };
      };
    };
    const type = body.event ?? "unknown";
    const eventId = eventIdHeader || body.id;
    if (!eventId) throw new PaymentProviderError("Webhook event id missing");
    const payment = body.payload?.payment?.entity;

    if ((type === "payment.captured" || type === "order.paid") && payment?.order_id) {
      return {
        kind: "payment_captured",
        eventId,
        orderId: payment.order_id,
        paymentId: payment.id,
        amountPaise: payment.amount,
        currency: payment.currency,
      };
    }
    if (type === "payment.failed" && payment?.order_id) {
      return {
        kind: "payment_failed",
        eventId,
        orderId: payment.order_id,
        paymentId: payment.id,
        reason: payment.error_description ?? undefined,
      };
    }
    if (type === "refund.processed" || type === "payment.refunded") {
      const refund = body.payload?.refund?.entity;
      const paymentId = refund?.payment_id ?? payment?.id;
      if (paymentId) {
        const refundedTotal = payment?.amount_refunded ?? refund?.amount ?? 0;
        const fullyRefunded = payment ? (payment.amount_refunded ?? 0) >= payment.amount || payment.status === "refunded" : false;
        return { kind: "refunded", eventId, paymentId, amountPaise: refundedTotal, fullyRefunded };
      }
    }
    return { kind: "ignored", eventId, type };
  },

  async testCredentials(creds) {
    try {
      await request(creds, "/orders?count=1");
      return true;
    } catch (error) {
      if (error instanceof PaymentProviderError && (error.status === 401 || error.status === 400)) return false;
      throw error;
    }
  },
};
