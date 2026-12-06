import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth";
import { SideNav } from "@/components/side-nav";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const t = await getTranslations("admin.nav");
  const items = [
    { href: "/admin", label: t("overview") },
    { href: "/admin/users", label: t("users") },
    { href: "/admin/contributions", label: t("contributions") },
    { href: "/admin/reports", label: t("reports") },
    { href: "/admin/audit", label: t("audit") },
  ];
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[200px_1fr]">
      <aside className="md:sticky md:top-24 md:self-start">
        <SideNav items={items} label="Admin" />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
