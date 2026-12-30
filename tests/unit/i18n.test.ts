import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isLocale, isOfferedLocale, locales, negotiateLocale, offeredLocales, rtlLocales } from "@/i18n/config";

const dir = path.resolve(__dirname, "../../src/messages");
const load = (l: string) => JSON.parse(readFileSync(path.join(dir, `${l}.json`), "utf8")) as Record<string, unknown>;

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") Object.assign(out, flatten(v as Record<string, unknown>, key));
    else out[key] = String(v);
  }
  return out;
}
const placeholders = (s: string) => (s.match(/\{(\w+)/g) ?? []).sort();

describe("locale negotiation", () => {
  it.each([
    ["hi-IN,hi;q=0.9,en;q=0.8", "hi"],
    ["ta", "ta"],
    ["en-US,en;q=0.9", "en"],
    ["xx-YY, ur;q=0.5", "ur"],
    ["fr;q=0.2, bn;q=0.8", "bn"],
    ["", "en"],
    [null, "en"],
    ["*", "en"],
    ["zh-CN", "zh"],
  ])("%s -> %s", (header, expected) => expect(negotiateLocale(header, locales)).toBe(expected));

  it("falls back to English for a language that is not offered yet", () => {
    for (const l of locales) expect(negotiateLocale(`${l}-IN,${l};q=0.9`)).toBe(isOfferedLocale(l) ? l : "en");
    expect(isOfferedLocale("xx")).toBe(false);
  });

  it("marks Urdu and Arabic as RTL", () => {
    expect(rtlLocales.has("ur")).toBe(true);
    expect(rtlLocales.has("ar")).toBe(true);
    expect(rtlLocales.has("hi")).toBe(false);
  });
});

describe("translation files", () => {
  const en = flatten(load("en"));

  it("exist for every configured locale", () => {
    const files = readdirSync(dir).map((f) => f.replace(".json", ""));
    for (const l of locales) expect(files).toContain(l);
    for (const f of files) expect(isLocale(f)).toBe(true);
  });

  it.each(locales.filter((l) => l !== "en"))("%s only uses keys that exist in English and keeps placeholders", (l) => {
    const tr = flatten(load(l));
    for (const [key, value] of Object.entries(tr)) {
      expect(en, `unknown key ${key} in ${l}`).toHaveProperty([key]);
      expect(placeholders(value), `${l}:${key}`).toEqual(placeholders(en[key]!));
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it("offers exactly the languages that are completely translated", () => {
    const complete = locales.filter((l) => {
      const tr = flatten(load(l));
      return Object.keys(en).every((key) => key in tr);
    });
    expect([...offeredLocales].sort()).toEqual([...complete].sort());
  });

  it("covers all Indian languages required by the spec", () => {
    for (const l of ["hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "ur"]) expect(isLocale(l)).toBe(true);
  });
});
