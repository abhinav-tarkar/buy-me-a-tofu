import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: async () => ({ data: null, error: new Error("db down") }) }),
}));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

const { PayloadTooLargeError, readJson, readTextLimited } = await import("@/lib/http");
const { memoryRateLimit, rateLimit, RATE_LIMITS } = await import("@/lib/security/rate-limit");
const { claimUpiSchema, contributionStatusSchema, createContributionSchema, translateSchema } = await import("@/lib/validation");
const { locales } = await import("@/i18n/config");

const post = (body: BodyInit) => new Request("https://tofu.example/x", { method: "POST", body, duplex: "half" } as RequestInit);

describe("body limits", () => {
  it("counts bytes, not characters", async () => {
    await expect(readTextLimited(post("₹".repeat(40)), 100)).rejects.toBeInstanceOf(PayloadTooLargeError);
    await expect(readTextLimited(post("₹".repeat(30)), 100)).resolves.toBe("₹".repeat(30));
  });
  it("stops an endless stream at the limit", async () => {
    let sent = 0;
    const endless = new ReadableStream({ pull: (c) => { sent += 1; c.enqueue(new Uint8Array(1024)); } });
    await expect(readTextLimited(post(endless), 4096)).rejects.toBeInstanceOf(PayloadTooLargeError);
    expect(sent).toBeLessThan(10);
  });
  it("parses normal JSON", async () => expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 }));
});

describe("rate limiting without the database", () => {
  it("still applies the limit", async () => {
    const results = [];
    for (let i = 0; i < RATE_LIMITS.login.limit + 1; i++) results.push(await rateLimit("login", "same-visitor"));
    expect(results.filter(Boolean)).toHaveLength(RATE_LIMITS.login.limit);
    expect(await rateLimit("login", "someone-else")).toBe(true);
  });
  it("resets after the window", () => {
    expect(memoryRateLimit("w", 1, 60, 0)).toBe(true);
    expect(memoryRateLimit("w", 1, 60, 1_000)).toBe(false);
    expect(memoryRateLimit("w", 1, 60, 60_001)).toBe(true);
  });
});

describe("strict request bodies", () => {
  it("refuses unexpected fields", () => {
    const ok = { username: "asha", amountPaise: 5000, idempotencyKey: "4b3f8a3e-2b8d-4a50-9c1e-6a5d3c2b1a00" };
    expect(createContributionSchema.safeParse(ok).success).toBe(true);
    expect(createContributionSchema.safeParse({ ...ok, status: "successful" }).success).toBe(false);
    expect(claimUpiSchema.safeParse({ utr: "", verified: true }).success).toBe(false);
  });
  it("translates into every site language, and no other", () => {
    for (const l of locales) expect(translateSchema.safeParse({ text: "hi", target: l.split("-")[0] }).success, l).toBe(true);
    expect(translateSchema.safeParse({ text: "hi", target: "xx" }).success).toBe(false);
  });
  it("only exports known statuses", () => expect(contributionStatusSchema.safeParse("paid").success).toBe(false));
});
