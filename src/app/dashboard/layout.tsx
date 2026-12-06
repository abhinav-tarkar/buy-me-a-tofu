import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { SideNav } from "@/components/side-nav";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/dashboard");
  const t = await getTranslations("dashboard.nav");
  const isCreator = Boolean(user.profile.username);
  const items = isCreator
    ? [
        { href: "/dashboard", label: t("overview") },
        { href: "/dashboard/contributions", label: t("contributions") },
        { href: "/dashboard/profile", label: t("profile") },
        { href: "/dashboard/payments", label: t("payments") },
        { href: "/dashboard/supported", label: t("supported") },
        { href: `/${user.profile.username}`, label: t("viewPage") },
      ]
    : [
        { href: "/dashboard", label: t("overview") },
        { href: "/dashboard/supported", label: t("supported") },
      ];
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[200px_1fr]">
      <aside className="md:sticky md:top-24 md:self-start">
        <SideNav items={items} label="Dashboard" />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
