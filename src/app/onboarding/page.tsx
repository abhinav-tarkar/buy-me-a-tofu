import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up your page", robots: { index: false } };

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding");
  if (user.profile.username) redirect("/dashboard");
  const t = await getTranslations("onboarding");
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-xl border bg-card p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mb-6 mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        <OnboardingForm siteHost={siteUrl().replace(/^https?:\/\//, "")} defaultName={user.profile.display_name} />
      </div>
      <p className="mt-6 text-center text-sm">
        {t("supporterOnly")} <Link href="/explore" className="font-semibold text-primary hover:underline">{t("exploreInstead")}</Link>
      </p>
    </div>
  );
}
