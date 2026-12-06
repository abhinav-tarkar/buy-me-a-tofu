import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";
import { clampPage } from "@/lib/utils";
import { intlLocale, type Locale } from "@/i18n/config";
import { Badge, statusTone } from "@/components/ui/badge";
import { Pagination } from "@/components/pagination";

const PAGE_SIZE = 25;

export default async function SupportedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser("/dashboard/supported");
  const page = clampPage((await searchParams).page);
  const [t, tr, format, locale] = await Promise.all([
    getTranslations("dashboard.supported"),
    getTranslations("receipt"),
    getFormatter(),
    getLocale(),
  ]);
  const supabase = await createClient();
  const { data, count } = await supabase
    .from("contributions")
    .select("reference, amount_paise, status, created_at, creator:profiles!contributions_creator_id_fkey(username, display_name)", { count: "exact" })
    .eq("supporter_user_id", user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    .returns<{ reference: string; amount_paise: number; status: string; created_at: string; creator: { username: string; display_name: string } | null }[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>
      {!data?.length ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {data.map((c) => (
            <li key={c.reference} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{c.creator?.display_name || c.creator?.username || "—"}</p>
                <p className="text-xs text-muted-foreground">
                  {format.dateTime(new Date(c.created_at), { dateStyle: "medium" })} ·{" "}
                  <Link className="font-mono hover:underline" href={`/receipt/${c.reference}`}>{c.reference}</Link>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold">{formatMoney(c.amount_paise, intlLocale[locale as Locale] ?? "en-IN")}</span>
                <Badge tone={statusTone(c.status)}>{tr(`statuses.${c.status as "pending"}`)}</Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} total={count ?? 0} pageSize={PAGE_SIZE} hrefFor={(p) => `/dashboard/supported?page=${p}`} />
    </div>
  );
}
