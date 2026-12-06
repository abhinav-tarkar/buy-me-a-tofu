/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, Download } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";
import { siteUrl } from "@/lib/env";
import { intlLocale, type Locale } from "@/i18n/config";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge, statusTone } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { BarChart } from "@/components/bar-chart";
import { CopyButton } from "@/components/copy-button";
import { qrDataUri } from "@/components/qr-code";
import type { Contribution } from "@/lib/types";

export default async function DashboardHome() {
  const user = await requireUser("/dashboard");
  const [t, tr, format, locale] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("receipt"),
    getFormatter(),
    getLocale(),
  ]);
  const p = user.profile;
  const name = p.display_name || p.username || user.email || "";

  if (!p.username) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">{t("welcome", { name })}</h1>
        <Card>
          <CardHeader>
            <CardTitle>{t("supporterHome")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link href="/onboarding" className={buttonVariants()}>{t("becomeCreator")}</Link>
            <Link href="/dashboard/supported" className={buttonVariants({ variant: "outline" })}>{t("nav.supported")}</Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const [monthly, recent, pending] = await Promise.all([
    supabase.rpc("creator_monthly_earnings", { p_creator: user.id, p_months: 12 }),
    supabase
      .from("contributions")
      .select("id, reference, supporter_name, is_anonymous, amount_paise, status, mode, created_at, message")
      .eq("creator_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<Contribution[]>(),
    supabase
      .from("contributions")
      .select("id", { count: "exact", head: true })
      .eq("creator_id", user.id)
      .eq("mode", "upi_direct")
      .eq("status", "pending")
      .not("supporter_claimed_at", "is", null),
  ]);

  const loc = intlLocale[locale as Locale] ?? "en-IN";
  const fmt = (v: number) => formatMoney(v, loc);
  const months = ((monthly.data ?? []) as { month: string; total_paise: number }[]).map((m) => ({
    label: format.dateTime(new Date(m.month), { month: "short" }),
    value: Number(m.total_paise),
  }));
  const thisMonth = months.at(-1)?.value ?? 0;
  const pageUrl = `${siteUrl()}/${p.username}`;
  const qr = await qrDataUri(pageUrl);

  const stats = [
    { label: t("totalReceived"), value: fmt(p.total_received_paise) },
    { label: t("supporters"), value: format.number(p.supporter_count) },
    { label: t("thisMonth"), value: fmt(thisMonth) },
    { label: t("awaitingConfirmation"), value: format.number(pending.count ?? 0), href: "/dashboard/contributions?status=pending" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("welcome", { name })}</h1>

      {!p.payment_mode ? (
        <Alert tone="warning">
          <p className="font-semibold">{t("setupPaymentsTitle")}</p>
          <p>{t("setupPaymentsBody")}</p>
          <Link href="/dashboard/payments" className={buttonVariants({ size: "sm", className: "mt-3" })}>
            {t("setupPaymentsCta")} <ArrowRight aria-hidden="true" className="rtl:rotate-180" />
          </Link>
        </Alert>
      ) : null}

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-5">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 text-2xl font-bold">
              {s.href ? <Link href={s.href} className="hover:underline">{s.value}</Link> : s.value}
            </dd>
          </div>
        ))}
      </dl>

      <Card>
        <CardHeader>
          <CardTitle>{t("monthlyEarnings")}</CardTitle>
          <CardDescription>{t("monthlyEarningsDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart data={months} formatValue={fmt} label={t("monthlyEarnings")} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t("recent")}</CardTitle>
            <Link href="/dashboard/contributions" className="text-sm text-primary hover:underline">{t("viewAll")}</Link>
          </CardHeader>
          <CardContent>
            {!recent.data?.length ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">{t("noContributions")}</p>
            ) : (
              <ul className="divide-y">
                {recent.data.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.is_anonymous ? t("contributions.anonymous") : c.supporter_name || t("contributions.anonymous")}</p>
                      <p className="text-xs text-muted-foreground">{format.relativeTime(new Date(c.created_at))}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold">{fmt(c.amount_paise)}</span>
                      <Badge tone={statusTone(c.status)}>{tr(`statuses.${c.status}`)}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("shareTitle")}</CardTitle>
            <CardDescription>{t("shareBody")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-sm" dir="ltr">{pageUrl}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={pageUrl} />
              <a href={qr} download={`tofu-${p.username}-qr.svg`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Download aria-hidden="true" /> {t("downloadQr")}
              </a>
            </div>
            <img src={qr} alt="" width={160} height={160} className="rounded-lg border bg-white p-2" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
