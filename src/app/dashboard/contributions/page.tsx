import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { requireCreator } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";
import { clampPage, cn, firstParam } from "@/lib/utils";
import { intlLocale, type Locale } from "@/i18n/config";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Pagination } from "@/components/pagination";
import { confirmUpiAction } from "../actions";
import type { Contribution, ContributionStatus } from "@/lib/types";

const PAGE_SIZE = 25;
const STATUSES: ContributionStatus[] = ["pending", "successful", "failed", "refunded"];

export default async function ContributionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireCreator();
  const sp = await searchParams;
  const page = clampPage(sp.page);
  const statusParam = firstParam(sp.status);
  const status = STATUSES.includes(statusParam as ContributionStatus) ? (statusParam as ContributionStatus) : null;

  const [t, tr, format, locale] = await Promise.all([
    getTranslations("dashboard.contributions"),
    getTranslations("receipt"),
    getFormatter(),
    getLocale(),
  ]);
  const fmt = (v: number) => formatMoney(v, intlLocale[locale as Locale] ?? "en-IN");

  const supabase = await createClient();
  let q = supabase
    .from("contributions")
    .select("id, reference, supporter_name, is_anonymous, message, amount_paise, status, mode, verification, upi_utr, supporter_claimed_at, created_at", { count: "exact" })
    .eq("creator_id", user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) q = q.eq("status", status);
  const { data, count } = await q.returns<Contribution[]>();

  const href = (p: number, s: string | null = status) =>
    `/dashboard/contributions?${new URLSearchParams({ ...(s ? { status: s } : {}), ...(p > 1 ? { page: String(p) } : {}) }).toString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <a href={`/api/dashboard/export${status ? `?status=${status}` : ""}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Download aria-hidden="true" /> {t("export")}
        </a>
      </div>

      <nav aria-label="Filter" className="flex flex-wrap gap-2">
        {[null, ...STATUSES].map((s) => (
          <Link
            key={s ?? "all"}
            href={href(1, s)}
            aria-current={status === s ? "page" : undefined}
            className={cn(buttonVariants({ variant: status === s ? "default" : "outline", size: "sm" }))}
          >
            {s ? tr(`statuses.${s}`) : t("all")}
          </Link>
        ))}
      </nav>

      {!data?.length ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="space-y-3">
          {data.map((c) => {
            const needsConfirm = c.mode === "upi_direct" && c.status === "pending";
            return (
              <li key={c.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {c.is_anonymous || !c.supporter_name ? t("anonymous") : c.supporter_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <time dateTime={c.created_at}>{format.dateTime(new Date(c.created_at), { dateStyle: "medium", timeStyle: "short" })}</time>
                      {" · "}
                      <span className="font-mono" dir="ltr">{c.reference}</span>
                      {" · "}
                      {tr(`methods.${c.mode}`)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold">{fmt(c.amount_paise)}</span>
                    <Badge tone={statusTone(c.status)}>{tr(`statuses.${c.status}`)}</Badge>
                  </div>
                </div>
                {c.message ? <p className="mt-2 whitespace-pre-line text-sm" dir="auto">{c.message}</p> : null}
                {needsConfirm ? (
                  <div className="mt-3 rounded-lg bg-warning-soft p-3 text-sm">
                    {c.upi_utr ? <p className="font-mono" dir="ltr">{t("utr", { utr: c.upi_utr })}</p> : null}
                    <p className="text-warning">{t("confirmHint")}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <form action={confirmUpiAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="received" value="yes" />
                        <Button type="submit" size="sm">{t("markReceived")}</Button>
                      </form>
                      <form action={confirmUpiAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="received" value="no" />
                        <Button type="submit" size="sm" variant="outline">{t("markNotReceived")}</Button>
                      </form>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} total={count ?? 0} pageSize={PAGE_SIZE} hrefFor={(p) => href(p)} />
    </div>
  );
}
