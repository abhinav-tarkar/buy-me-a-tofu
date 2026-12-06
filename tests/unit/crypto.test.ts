import { createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, hmacSha256Hex, timingSafeEqual } from "@/lib/security/crypto";

const key = randomBytes(32).toString("base64");

describe("AES-256-GCM secret encryption", () => {
  it("round-trips", async () => {
    const ct = await encryptSecret("rzp_secret_abc123", key);
    expect(ct.startsWith("v1:")).toBe(true);
    expect(ct).not.toContain("rzp_secret_abc123");
    expect(await decryptSecret(ct, key)).toBe("rzp_secret_abc123");
  });

  it("uses a fresh IV every time", async () => {
    const a = await encryptSecret("same", key);
    const b = await encryptSecret("same", key);
    expect(a).not.toBe(b);
  });

  it("rejects tampered ciphertext", async () => {
    const ct = await encryptSecret("secret", key);
    const [v, iv, body] = ct.split(":");
    const flipped = Buffer.from(body!, "base64");
    flipped[0] = flipped[0]! ^ 0xff;
    await expect(decryptSecret(`${v}:${iv}:${flipped.toString("base64")}`, key)).rejects.toThrow();
  });

  it("rejects the wrong key", async () => {
    const ct = await encryptSecret("secret", key);
    await expect(decryptSecret(ct, randomBytes(32).toString("base64"))).rejects.toThrow();
  });

  it("rejects short keys", async () => {
    await expect(encryptSecret("x", randomBytes(16).toString("base64"))).rejects.toThrow();
  });
});

describe("HMAC + constant-time compare", () => {
  it("matches Node's HMAC-SHA256", async () => {
    const expected = createHmac("sha256", "s3cret").update("order_1|pay_1").digest("hex");
    expect(await hmacSha256Hex("s3cret", "order_1|pay_1")).toBe(expected);
  });

  it("compares strings", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
    expect(timingSafeEqual("", "")).toBe(true);
  });
});
