import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { razorpayProvider } from "@/lib/payments/razorpay";

const creds = { keyId: "rzp_test_abcdefgh12", keySecret: "test_secret_value" };
const sign = (secret: string, msg: string) => createHmac("sha256", secret).update(msg).digest("hex");

describe("Razorpay checkout signature", () => {
  it("accepts a valid signature", async () => {
    const sig = sign(creds.keySecret, "order_ABC123|pay_XYZ789");
    expect(await razorpayProvider.verifyCheckoutSignature(creds, "order_ABC123", "pay_XYZ789", sig)).toBe(true);
  });

  it("rejects a signature for a different payment (replay onto another order)", async () => {
    const sig = sign(creds.keySecret, "order_ABC123|pay_XYZ789");
    expect(await razorpayProvider.verifyCheckoutSignature(creds, "order_OTHER1", "pay_XYZ789", sig)).toBe(false);
  });

  it("rejects a signature made with another secret", async () => {
    const sig = sign("attacker_secret", "order_ABC123|pay_XYZ789");
    expect(await razorpayProvider.verifyCheckoutSignature(creds, "order_ABC123", "pay_XYZ789", sig)).toBe(false);
  });
});

describe("Razorpay webhook", () => {
  const body = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 5000, currency: "INR", status: "captured" } } },
  });

  it("verifies signature over the raw body", async () => {
    const sig = sign("whsec", body);
    expect(await razorpayProvider.verifyWebhookSignature("whsec", body, sig)).toBe(true);
    expect(await razorpayProvider.verifyWebhookSignature("whsec", body + " ", sig)).toBe(false);
    expect(await razorpayProvider.verifyWebhookSignature("whsec", body, "")).toBe(false);
    expect(await razorpayProvider.verifyWebhookSignature("whsec", body, "not-hex")).toBe(false);
  });

  it("parses payment.captured", () => {
    expect(razorpayProvider.parseWebhook(body, "evt_1")).toEqual({
      kind: "payment_captured",
      eventId: "evt_1",
      orderId: "order_1",
      paymentId: "pay_1",
      amountPaise: 5000,
      currency: "INR",
    });
  });

  it("parses payment.failed", () => {
    const failed = JSON.stringify({
      event: "payment.failed",
      payload: { payment: { entity: { id: "pay_2", order_id: "order_2", amount: 5000, currency: "INR", status: "failed", error_description: "Bank declined" } } },
    });
    expect(razorpayProvider.parseWebhook(failed, "evt_2")).toMatchObject({ kind: "payment_failed", orderId: "order_2", reason: "Bank declined" });
  });

  it("parses full and partial refunds", () => {
    const full = JSON.stringify({
      event: "refund.processed",
      payload: {
        refund: { entity: { id: "rfnd_1", payment_id: "pay_3", amount: 5000 } },
        payment: { entity: { id: "pay_3", order_id: "order_3", amount: 5000, amount_refunded: 5000, currency: "INR", status: "refunded" } },
      },
    });
    expect(razorpayProvider.parseWebhook(full, "evt_3")).toMatchObject({ kind: "refunded", paymentId: "pay_3", fullyRefunded: true });
    const partial = JSON.stringify({
      event: "refund.processed",
      payload: {
        refund: { entity: { id: "rfnd_2", payment_id: "pay_4", amount: 1000 } },
        payment: { entity: { id: "pay_4", order_id: "order_4", amount: 5000, amount_refunded: 1000, currency: "INR", status: "captured" } },
      },
    });
    expect(razorpayProvider.parseWebhook(partial, "evt_4")).toMatchObject({ kind: "refunded", fullyRefunded: false });
  });

  it("ignores unrelated events but keeps the event id", () => {
    expect(razorpayProvider.parseWebhook(JSON.stringify({ event: "settlement.processed" }), "evt_5")).toEqual({
      kind: "ignored",
      eventId: "evt_5",
      type: "settlement.processed",
    });
  });

  it("requires an event id", () => {
    expect(() => razorpayProvider.parseWebhook(JSON.stringify({ event: "payment.captured" }), null)).toThrow();
  });
});

describe("Razorpay API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("retries transient 5xx on GET and succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("oops", { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ id: "pay_9", order_id: "order_9", amount: 2000, currency: "INR", status: "captured" }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const p = await razorpayProvider.fetchPayment(creds, "pay_9");
    expect(p).toMatchObject({ paymentId: "pay_9", status: "captured", amountPaise: 2000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.razorpay.com/v1/payments/pay_9");
    expect((init as RequestInit).headers).toMatchObject({ Authorization: `Basic ${btoa(`${creds.keyId}:${creds.keySecret}`)}` });
  });

  it("does not retry 4xx and reports invalid credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: { description: "Authentication failed" } }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await razorpayProvider.testCredentials(creds)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed payment ids before calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(razorpayProvider.fetchPayment(creds, "../orders")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates orders with our reference as receipt", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ id: "order_N1", amount: 5000, currency: "INR" }));
    vi.stubGlobal("fetch", fetchMock);
    const order = await razorpayProvider.createOrder(creds, { amountPaise: 5000, currency: "INR", reference: "TOFU-AAAA-BBBB-CCCC" });
    expect(order).toEqual({ orderId: "order_N1", amountPaise: 5000, currency: "INR" });
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body).toMatchObject({ amount: 5000, currency: "INR", receipt: "TOFU-AAAA-BBBB-CCCC" });
  });
});
