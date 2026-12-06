import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { clampPage, firstParam } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/pagination";
import { resolveReportAction } from "../actions";

const PAGE_SIZE = 20;

export default async function AdminReports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const page = clampPage(sp.page);
  const status = ["open", "resolved", "dismissed"].includes(firstParam(sp.status) ?? "") ? firstParam(sp.status)! : "open";
  const [t, tp, format] = await Promise.all([getTranslations("admin"), getTranslations("profile"), getFormatter()]);
  const supabase = await createClient();
  const { data, count } = await supabase
    .from("abuse_reports")
    .select("id, reason, details, status, created_at, creator:profiles!abuse_reports_creator_id_fkey(username, display_name)", { count: "exact" })
    .eq("status", status)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    .returns<{ id: string; reason: string; details: string; status: string; created_at: string; creator: { username: string | null; display_name: string } | null }[]>();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("nav.reports")}</h1>
      <nav className="flex gap-2 text-sm">
        {["open", "resolved", "dismissed"].map((s) => (
          <Link key={s} href={`/admin/reports?status=${s}`} aria-current={s === status ? "page" : undefined} className={s === status ? "font-semibold text-primary" : "text-muted-foreground hover:underline"}>
            {s}
          </Link>
        ))}
      </nav>
      {!data?.length ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {t("reported")}:{" "}
                  {r.creator?.username ? <Link className="text-primary hover:underline" href={`/${r.creator.username}`}>@{r.creator.username}</Link> : "—"}
                </p>
                <span className="text-xs text-muted-foreground">{format.dateTime(new Date(r.created_at), { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
              <p className="mt-1 text-sm"><Badge tone="warning">{tp(`reasons.${r.reason as "spam"}`)}</Badge></p>
              {r.details ? <p className="mt-2 whitespace-pre-line text-sm" dir="auto">{r.details}</p> : null}
              {r.status === "open" ? (
                <div className="mt-3 flex gap-2">
                  <form action={resolveReportAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value="resolved" />
                    <Button type="submit" size="sm">{t("resolve")}</Button>
                  </form>
                  <form action={resolveReportAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="status" value="dismissed" />
                    <Button type="submit" size="sm" variant="outline">{t("dismiss")}</Button>
                  </form>
                  {r.creator?.username ? (
                    <Link href={`/admin/users?q=${encodeURIComponent(r.creator.username)}`} className="ms-auto text-sm text-primary hover:underline">
                      {t("suspend")} →
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} total={count ?? 0} pageSize={PAGE_SIZE} hrefFor={(p) => `/admin/reports?status=${status}&page=${p}`} />
    </div>
  );
}
