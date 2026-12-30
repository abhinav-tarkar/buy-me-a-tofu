"use server";
import { cookies } from "next/headers";
import { isOfferedLocale, LOCALE_COOKIE } from "@/i18n/config";

/** Persist the visitor's language choice for one year. */
export async function setLocaleAction(locale: string) {
  if (!isOfferedLocale(locale)) return { ok: false as const };
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false,
  });
  return { ok: true as const };
}
