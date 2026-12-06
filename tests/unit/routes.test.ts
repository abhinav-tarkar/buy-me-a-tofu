import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security/rate-limit", () => ({ rateLimit: vi.fn(async () => true) }));
vi.mock("@/lib/auth", () => ({ getActiveUser: vi.fn(async () => null) }));
vi.mock("@/lib/payments/service", () => {
  class PaymentFlowError extends Error {
    constructor(public code: string) {
      super(code);
    }
  }
  return {
    PaymentFlowError,
    startContribution: vi.fn(async () => ({ reference: "TOFU-AAAA-BBBB-CCCC", mode: "razorpay", status: "pending" })),
    handleRazorpayWebhook: vi.fn(),
  };
});

process.env.NEXT_PUBLIC_SITE_URL = "https://tofu.example";
process.env.IP_HASH_SALT = "test-salt-test-salt";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key-for-tests";
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");

const { POST: createContribution } = await import("@/app/api/contributions/route");
const { POST: webhook } = await import("@/app/api/webhooks/razorpay/[token]/route");
const service = await import("@/lib/payments/service");
const { rateLimit } = await import("@/lib/security/rate-limit");

const validBody = { username: "asha", amountPaise: 5000, idempotencyKey: "4b3f8a3e-2b8d-4a50-9c1e-6a5d3c2b1a00" };
const req = (body: unknown, origin = "https://tofu.example") =>
  new Request("https://tofu.example/api/contributions", {
    method: "POST",
    headers: { "content-type": "application/json", origin, host: "tofu.example" },
    body: JSON.stringify(body),
  });

describe("POST /api/contributions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a contribution for valid same-origin input", async () => {
    const res = await createContribution(req(validBody));
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("blocks cross-origin requests (CSRF)", async () => {
    const res = await createContribution(req(validBody, "https://evil.example"));
    expect(res.status).toBe(403);
    expect(service.startContribution).not.toHaveBeenCalled();
  });

  it("rejects invalid input", async () => {
    const res = await createContribution(req({ ...validBody, amountPaise: 1 }));
    expect(res.status).toBe(422);
  });

  it("returns 429 when rate limited", async () => {
    vi.mocked(rateLimit).mockResolvedValueOnce(false);
    const res = await createContribution(req(validBody));
    expect(res.status).toBe(429);
  });

  it("maps unavailable creators to 409 without leaking details", async () => {
    vi.mocked(service.startContribution).mockRejectedValueOnce(new service.PaymentFlowError("creator_unavailable"));
    const res = await createContribution(req(validBody));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "creator_unavailable" });
  });
});

describe("POST /api/webhooks/razorpay/[token]", () => {
  const token = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";
  const call = (t: string) =>
    webhook(new Request(`https://tofu.example/api/webhooks/razorpay/${t}`, { method: "POST", body: "{}" }), {
      params: Promise.resolve({ token: t }),
    });

  it("404s on malformed tokens without touching the database", async () => {
    const res = await call("not-a-uuid");
    expect(res.status).toBe(404);
    expect(service.handleRazorpayWebhook).not.toHaveBeenCalled();
  });

  it("401s on bad signatures", async () => {
    vi.mocked(service.handleRazorpayWebhook).mockResolvedValueOnce("invalid_signature");
    expect((await call(token)).status).toBe(401);
  });

  it("acknowledges duplicates with 200 so the gateway stops retrying", async () => {
    vi.mocked(service.handleRazorpayWebhook).mockResolvedValueOnce("duplicate");
    expect((await call(token)).status).toBe(200);
  });

  it("returns 500 on processing errors so the gateway retries", async () => {
    vi.mocked(service.handleRazorpayWebhook).mockRejectedValueOnce(new Error("db down"));
    expect((await call(token)).status).toBe(500);
  });
});
