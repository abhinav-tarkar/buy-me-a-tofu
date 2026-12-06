import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { sanitizeSearch } from "@/lib/data/public";
import { clampPage, firstParam } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/pagination";
import { setSuspensionAction } from "../actions";

const PAGE_SIZE = 30;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = sanitizeSearch(firstParam(sp.q) ?? "");
  const page = clampPage(sp.page);
  const [t, format] = await Promise.all([getTranslations("admin"), getFormatter()]);

  const supabase = await createClient();
  let query = supabase
    .from("profiles")
    .select("id, username, display_name, role, is_suspended, suspended_reason, supporter_count, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.or(`username.ilike."*${q}*",display_name.ilike."*${q}*"`);
  const { data, count } = await query.returns<
    { id: string; username: string | null; display_name: string; role: string; is_suspended: boolean; suspended_reason: string | null; supporter_count: number; created_at: string }[]
  >();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("nav.users")}</h1>
      <form className="flex max-w-md gap-2" action="/admin/users">
        <label htmlFor="q" className="sr-only">{t("searchUsers")}</label>
        <Input id="q" name="q" defaultValue={q} placeholder={t("searchUsers")} />
        <Button type="submit" variant="secondary">Search</Button>
      </form>
      {!data?.length ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {data.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">
                  {u.display_name || "—"}{" "}
                  {u.username ? <Link className="text-sm text-primary hover:underline" href={`/${u.username}`}>@{u.username}</Link> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("role")}: {u.role} · {t("joined")}: {format.dateTime(new Date(u.created_at), { dateStyle: "medium" })}
                  {u.suspended_reason ? ` · ${u.suspended_reason}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {u.is_suspended ? <Badge tone="danger">{t("stats.suspended")}</Badge> : null}
                {u.role !== "admin" ? (
                  <form action={setSuspensionAction} className="flex items-center gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="suspend" value={u.is_suspended ? "false" : "true"} />
                    {!u.is_suspended ? (
                      <Input name="reason" placeholder={t("suspendReason")} aria-label={t("suspendReason")} className="h-9 w-48" maxLength={200} />
                    ) : null}
                    <Button type="submit" size="sm" variant={u.is_suspended ? "outline" : "danger"}>
                      {u.is_suspended ? t("unsuspend") : t("suspend")}
                    </Button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} total={count ?? 0} pageSize={PAGE_SIZE} hrefFor={(p) => `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`} />
    </div>
  );
}
