import { describe, expect, it } from "vitest";
import {
  createContributionSchema,
  profileLinkSchema,
  razorpaySettingsSchema,
  upiSettingsSchema,
  usernameSchema,
  passwordSchema,
} from "@/lib/validation";

describe("usernames", () => {
  it.each(["asha", "dev_raj", "tofu-fan-99", "a1b"])("accepts %s", (u) => expect(usernameSchema.safeParse(u).success).toBe(true));
  it.each(["ab", "-asha", "asha-", "has space", "émile", "a".repeat(31), "UPPER!", "../etc"])("rejects %s", (u) =>
    expect(usernameSchema.safeParse(u).success).toBe(false),
  );
  it("lowercases", () => expect(usernameSchema.parse("Asha")).toBe("asha"));
});

describe("contributions", () => {
  const valid = { username: "asha", amountPaise: 5000, idempotencyKey: "4b3f8a3e-2b8d-4a50-9c1e-6a5d3c2b1a00" };
  it("accepts minimal input", () => expect(createContributionSchema.safeParse(valid).success).toBe(true));
  it("enforces amount limits", () => {
    expect(createContributionSchema.safeParse({ ...valid, amountPaise: 999 }).success).toBe(false);
    expect(createContributionSchema.safeParse({ ...valid, amountPaise: 10_000_001 }).success).toBe(false);
    expect(createContributionSchema.safeParse({ ...valid, amountPaise: 50.5 }).success).toBe(false);
    expect(createContributionSchema.safeParse({ ...valid, amountPaise: "5000" }).success).toBe(false);
  });
  it("strips control characters and enforces length", () => {
    const r = createContributionSchema.parse({ ...valid, supporterName: "  Ravi\u0000\u0007  ", message: "Hi\nthere\u0008" });
    expect(r.supporterName).toBe("Ravi");
    expect(r.message).toBe("Hi\nthere");
    expect(createContributionSchema.safeParse({ ...valid, message: "x".repeat(501) }).success).toBe(false);
  });
  it("requires a UUID idempotency key", () => {
    expect(createContributionSchema.safeParse({ ...valid, idempotencyKey: "1" }).success).toBe(false);
  });
});

describe("profile links", () => {
  it("only allows http(s)", () => {
    expect(profileLinkSchema.safeParse({ label: "Site", url: "https://example.com" }).success).toBe(true);
    expect(profileLinkSchema.safeParse({ label: "x", url: "javascript:alert(1)" }).success).toBe(false);
    expect(profileLinkSchema.safeParse({ label: "x", url: "data:text/html,<script>" }).success).toBe(false);
  });
});

describe("payment settings", () => {
  it("validates Razorpay key ids", () => {
    expect(razorpaySettingsSchema.safeParse({ keyId: "rzp_live_AbCdEf123456" }).success).toBe(true);
    expect(razorpaySettingsSchema.safeParse({ keyId: "sk_live_123" }).success).toBe(false);
  });
  it("validates UPI IDs", () => {
    expect(upiSettingsSchema.safeParse({ vpa: "asha.writes@okaxis", payeeName: "Asha" }).success).toBe(true);
    expect(upiSettingsSchema.safeParse({ vpa: "not-a-vpa", payeeName: "Asha" }).success).toBe(false);
    expect(upiSettingsSchema.safeParse({ vpa: "a@b&am=1", payeeName: "Asha" }).success).toBe(false);
  });
});

describe("passwords", () => {
  it("requires 10-72 chars", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("long enough pass").success).toBe(true);
    expect(passwordSchema.safeParse("x".repeat(73)).success).toBe(false);
  });
});
