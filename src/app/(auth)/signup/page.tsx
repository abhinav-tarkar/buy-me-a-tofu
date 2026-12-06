import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SignupForm } from "@/components/auth/auth-forms";
import { GoogleButton } from "@/components/auth/google-button";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage() {
  if ((await getSessionUser())?.profile) redirect("/dashboard");
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="text-2xl font-bold">{t("signupTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("signupSubtitle")}</p>
      <GoogleButton next="/onboarding" />
      <SignupForm />
      <p className="mt-6 text-center text-sm">
        {t("haveAccount")} <Link href="/login" className="font-semibold text-primary hover:underline">{t("loginButton")}</Link>
      </p>
    </>
  );
}
