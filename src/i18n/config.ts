/** Every language with a translation file. Most are unfinished: see offeredLocales. */
export const locales = [
  "en", "hi", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "ur",
  "es", "fr", "de", "pt", "ar", "zh", "ja",
] as const;

export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/**
 * The languages visitors can use. A language is listed only when every string in en.json is translated,
 * so nobody meets a half-English page, least of all while paying. The unit tests fail if an unfinished
 * language is added here, or a finished one is left out.
 */
export const offeredLocales: readonly Locale[] = ["en"];

export const LOCALE_COOKIE = "NEXT_LOCALE";

export const rtlLocales: ReadonlySet<Locale> = new Set(["ur", "ar"]);

/** Native names so people can always find their own language. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  bn: "বাংলা",
  ta: "தமிழ்",
  te: "తెలుగు",
  mr: "मराठी",
  gu: "ગુજરાતી",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
  pa: "ਪੰਜਾਬੀ",
  ur: "اردو",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
  ar: "العربية",
  zh: "中文",
  ja: "日本語",
};

/** Intl locale used for number/date formatting (Indian digit grouping where relevant). */
export const intlLocale: Record<Locale, string> = {
  en: "en-IN", hi: "hi-IN", bn: "bn-IN", ta: "ta-IN", te: "te-IN", mr: "mr-IN", gu: "gu-IN",
  kn: "kn-IN", ml: "ml-IN", pa: "pa-IN", ur: "ur-IN", es: "es", fr: "fr", de: "de", pt: "pt",
  ar: "ar", zh: "zh-CN", ja: "ja",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** Known, and complete enough to show. */
export function isOfferedLocale(value: unknown): value is Locale {
  return isLocale(value) && offeredLocales.includes(value);
}

/**
 * Pick the best supported locale from an Accept-Language header,
 * honouring q-values and falling back from region to base language.
 */
export function negotiateLocale(
  acceptLanguage: string | null | undefined,
  offered: readonly Locale[] = offeredLocales,
): Locale {
  const usable = (tag: string): tag is Locale => isLocale(tag) && offered.includes(tag);
  if (!acceptLanguage) return defaultLocale;
  const ranked = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const quality = q ? Number(q.slice(2)) : 1;
      return { tag: (tag ?? "").toLowerCase(), quality: Number.isFinite(quality) ? quality : 0, index };
    })
    .filter((x) => x.tag && x.tag !== "*" && x.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);

  for (const { tag } of ranked) {
    if (usable(tag)) return tag;
    const base = tag.split("-")[0] ?? "";
    if (usable(base)) return base;
  }
  return defaultLocale;
}
