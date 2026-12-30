import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { defaultLocale, isOfferedLocale, LOCALE_COOKIE, negotiateLocale, type Locale } from "./config";
import en from "@/messages/en.json";

type Messages = Record<string, unknown>;

function deepMerge(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const existing = out[key];
    out[key] =
      value && typeof value === "object" && !Array.isArray(value) && existing && typeof existing === "object"
        ? deepMerge(existing as Messages, value as Messages)
        : value;
  }
  return out;
}

export async function resolveLocale(): Promise<Locale> {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isOfferedLocale(cookieLocale)) return cookieLocale;
  return negotiateLocale((await headers()).get("accept-language"));
}

/**
 * Locale comes from the user's saved choice (cookie) or their browser's
 * Accept-Language header. Only complete languages are offered (see offeredLocales).
 * A key added to en.json later still falls back to English until it is translated.
 */
export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  let messages: Messages = en;
  if (locale !== defaultLocale) {
    try {
      const localized = (await import(`../messages/${locale}.json`)).default as Messages;
      messages = deepMerge(en, localized);
    } catch {
      messages = en;
    }
  }
  return {
    locale,
    messages,
    timeZone: "Asia/Kolkata",
    onError(error) {
      if (process.env.NODE_ENV !== "production") console.warn(error.message);
    },
    getMessageFallback({ key, namespace }) {
      return namespace ? `${namespace}.${key}` : key;
    },
  };
});
