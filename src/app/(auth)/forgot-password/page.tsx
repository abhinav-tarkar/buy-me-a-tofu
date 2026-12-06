import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="text-2xl font-bold">{t("forgotTitle")}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("forgotSubtitle")}</p>
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="text-primary hover:underline">{t("loginButton")}</Link>
      </p>
    </>
  );
}
