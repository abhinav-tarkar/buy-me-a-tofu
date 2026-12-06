import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/auth/auth-forms";
import { GoogleButton } from "@/components/auth/google-button";
import { Alert } from "@/components/ui/alert";
import { getSessionUser } from "@/lib/auth";
import { firstParam, safeRedirectPath } from "@/lib/utils";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeRedirectPath(firstParam(sp.next), "/dashboard");
  if ((await getSessionUser())?.profile) redirect(next);
  const t = await getTranslations("auth");
  const error = firstParam(sp.error);
  return (
    <>
      <h1 className="text-2xl font-bold">{t("loginTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("loginSubtitle")}</p>
      {error ? <Alert tone="danger" className="mb-4">{error === "link" ? t("linkInvalid") : t("genericError")}</Alert> : null}
      <GoogleButton next={next} />
      <LoginForm next={next} />
      <p className="mt-6 text-center text-sm">
        {t("noAccount")} <Link href="/signup" className="font-semibold text-primary hover:underline">{t("signupButton")}</Link>
      </p>
    </>
  );
}
