import { describe, expect, it } from "vitest";
import { decideTransition, type ContributionSnapshot } from "@/lib/payments/state";
import type { PaymentEvent } from "@/lib/payments/types";

const base: ContributionSnapshot = { status: "pending", amount_paise: 5000, currency: "INR", provider_payment_id: null };
const captured: PaymentEvent = { kind: "payment_captured", eventId: "e1", orderId: "order_1", paymentId: "pay_1", amountPaise: 5000, currency: "INR" };

describe("payment state machine", () => {
  it("pending + captured -> successful", () => {
    const d = decideTransition(base, captured);
    expect(d).toMatchObject({ action: "update", to: "successful", fromStatuses: ["pending", "failed"] });
  });

  it("duplicate capture is a no-op (no double counting)", () => {
    expect(decideTransition({ ...base, status: "successful" }, captured)).toMatchObject({ action: "noop" });
  });

  it("rejects amount tampering", () => {
    expect(decideTransition(base, { ...captured, amountPaise: 100 })).toMatchObject({ action: "reject" });
    expect(decideTransition(base, { ...captured, currency: "USD" })).toMatchObject({ action: "reject" });
  });

  it("late failure never downgrades a successful payment", () => {
    const failed: PaymentEvent = { kind: "payment_failed", eventId: "e2", orderId: "order_1", paymentId: "pay_x" };
    expect(decideTransition({ ...base, status: "successful" }, failed)).toMatchObject({ action: "noop" });
    expect(decideTransition(base, failed)).toMatchObject({ action: "update", to: "failed" });
  });

  it("capture after failure (retry inside checkout) succeeds", () => {
    expect(decideTransition({ ...base, status: "failed" }, captured)).toMatchObject({ action: "update", to: "successful" });
  });

  it("full refund only from successful; partial refunds ignored", () => {
    const refund: PaymentEvent = { kind: "refunded", eventId: "e3", paymentId: "pay_1", amountPaise: 5000, fullyRefunded: true };
    expect(decideTransition({ ...base, status: "successful" }, refund)).toMatchObject({ action: "update", to: "refunded" });
    expect(decideTransition(base, refund)).toMatchObject({ action: "noop" });
    expect(decideTransition({ ...base, status: "successful" }, { ...refund, fullyRefunded: false })).toMatchObject({ action: "noop" });
  });

  it("ignored events do nothing", () => {
    expect(decideTransition(base, { kind: "ignored", eventId: "e4", type: "x" })).toMatchObject({ action: "noop" });
  });
});
