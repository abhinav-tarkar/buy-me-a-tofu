import type { ContributionStatus } from "@/lib/types";
import type { PaymentEvent } from "./types";

export interface ContributionSnapshot {
  status: ContributionStatus;
  amount_paise: number;
  currency: string;
  provider_payment_id: string | null;
}

export type Transition =
  | { action: "update"; to: ContributionStatus; fromStatuses: ContributionStatus[]; patch: Record<string, unknown> }
  | { action: "noop"; reason: string }
  | { action: "reject"; reason: string };

/**
 * Pure decision function: given the current contribution and a verified
 * gateway fact, decide the state change. Never downgrades a successful
 * payment, so duplicate or out-of-order webhooks are harmless.
 */
export function decideTransition(current: ContributionSnapshot, event: PaymentEvent): Transition {
  switch (event.kind) {
    case "payment_captured": {
      if (event.amountPaise !== current.amount_paise || event.currency !== current.currency) {
        return { action: "reject", reason: "amount_or_currency_mismatch" };
      }
      if (current.status === "pending" || current.status === "failed") {
        return {
          action: "update",
          to: "successful",
          fromStatuses: ["pending", "failed"],
          patch: { provider_payment_id: event.paymentId, verification: "gateway", failure_reason: null },
        };
      }
      return { action: "noop", reason: `already_${current.status}` };
    }
    case "payment_failed": {
      if (current.status === "pending") {
        return {
          action: "update",
          to: "failed",
          fromStatuses: ["pending"],
          patch: { failure_reason: (event.reason ?? "payment_failed").slice(0, 200) },
        };
      }
      return { action: "noop", reason: `ignore_failure_when_${current.status}` };
    }
    case "refunded": {
      if (current.status !== "successful") return { action: "noop", reason: `refund_when_${current.status}` };
      if (!event.fullyRefunded) return { action: "noop", reason: "partial_refund" };
      return { action: "update", to: "refunded", fromStatuses: ["successful"], patch: {} };
    }
    default:
      return { action: "noop", reason: "ignored_event" };
  }
}
