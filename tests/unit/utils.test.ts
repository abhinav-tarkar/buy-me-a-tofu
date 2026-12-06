import { describe, expect, it } from "vitest";
import { safeRedirectPath, clampPage } from "@/lib/utils";
import { csvCell, csvRow } from "@/lib/security/csv";
import { generateReference, isValidReference } from "@/lib/reference";
import { buildUpiUri } from "@/lib/upi";
import { estimateGatewayFee, formatMoney, isValidAmount, rupeesToPaise } from "@/lib/money";
import { getClientIp, isSameOrigin } from "@/lib/security/request";
import { withRetry, RetryableError } from "@/lib/retry";

describe("safeRedirectPath (open redirect protection)", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/explore?q=a", "/explore?q=a"],
    ["//evil.com", "/fallback"],
    ["https://evil.com", "/fallback"],
    ["/\\evil.com", "/fallback"],
    ["javascript:alert(1)", "/fallback"],
    ["/ok\r\nSet-Cookie: x", "/fallback"],
    [null, "/fallback"],
  ])("%s -> %s", (input, expected) => expect(safeRedirectPath(input as string | null, "/fallback")).toBe(expected));
});

describe("CSV export", () => {
  it("neutralises formula injection", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-2")).toBe("'-2");
  });
  it("quotes commas and newlines", () => {
    expect(csvRow(["a,b", "c\nd", null])).toBe('"a,b","c\nd",\r\n');
  });
});

describe("transaction references", () => {
  it("are well-formed and unique", () => {
    const refs = new Set(Array.from({ length: 2000 }, generateReference));
    expect(refs.size).toBe(2000);
    for (const r of refs) expect(isValidReference(r)).toBe(true);
  });
  it("reject lookalikes", () => {
    expect(isValidReference("TOFU-0000-1111-IIII")).toBe(false);
    expect(isValidReference("tofu-aaaa-bbbb-cccc")).toBe(false);
  });
});

describe("UPI deep link", () => {
  it("encodes all fields", () => {
    const uri = buildUpiUri({ vpa: "asha@okaxis", payeeName: "Asha Writes", amountPaise: 5050, reference: "TOFU-AAAA-BBBB-CCCC" });
    expect(uri.startsWith("upi://pay?")).toBe(true);
    const params = new URLSearchParams(uri.split("?")[1]);
    expect(params.get("pa")).toBe("asha@okaxis");
    expect(params.get("pn")).toBe("Asha Writes");
    expect(params.get("am")).toBe("50.50");
    expect(params.get("cu")).toBe("INR");
    expect(params.get("tr")).toBe("TOFU-AAAA-BBBB-CCCC");
    expect(uri).not.toContain("+");
  });
});

describe("money", () => {
  it("converts and validates", () => {
    expect(rupeesToPaise(49.99)).toBe(4999);
    expect(isValidAmount(1000)).toBe(true);
    expect(isValidAmount(999)).toBe(false);
    expect(isValidAmount(1000.5)).toBe(false);
    expect(formatMoney(10_000_000)).toContain("1,00,000");
    expect(estimateGatewayFee(10_000)).toBe(236);
  });
});

describe("request helpers", () => {
  it("prefers Cloudflare's client IP", () => {
    expect(getClientIp(new Headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(getClientIp(new Headers({ "x-forwarded-for": "3.3.3.3, 10.0.0.1" }))).toBe("3.3.3.3");
  });
  it("checks same-origin for CSRF", () => {
    const site = "https://buymeatofu.example";
    expect(isSameOrigin(new Headers({ origin: site, host: "buymeatofu.example" }), site)).toBe(true);
    expect(isSameOrigin(new Headers({ origin: "https://evil.example", host: "buymeatofu.example" }), site)).toBe(false);
    expect(isSameOrigin(new Headers({ "sec-fetch-site": "same-origin" }), site)).toBe(true);
    expect(isSameOrigin(new Headers({}), site)).toBe(false);
  });
});

describe("pagination params", () => {
  it("clamps", () => {
    expect(clampPage("3")).toBe(3);
    expect(clampPage("-1")).toBe(1);
    expect(clampPage("abc")).toBe(1);
    expect(clampPage("99999999", 100)).toBe(100);
  });
});

describe("withRetry", () => {
  it("retries retryable errors with backoff then succeeds", async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const result = await withRetry(
      async () => {
        calls++;
        if (calls < 3) throw new RetryableError("flaky");
        return "ok";
      },
      { retries: 3, sleep: async (ms) => void sleeps.push(ms) },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(sleeps).toHaveLength(2);
  });
  it("does not retry non-retryable errors", async () => {
    let calls = 0;
    await expect(
      withRetry(async () => {
        calls++;
        throw new Error("bad request");
      }),
    ).rejects.toThrow("bad request");
    expect(calls).toBe(1);
  });
});
