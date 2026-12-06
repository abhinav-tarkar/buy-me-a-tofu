import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ResetPasswordForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

/** Reached from the recovery email link, which signs the user in first. */
export default async function ResetPasswordPage() {
  if (!(await getSessionUser())) redirect("/login?error=link");
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("resetTitle")}</h1>
      <ResetPasswordForm />
    </>
  );
}
