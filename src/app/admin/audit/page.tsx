import { getFormatter, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { clampPage } from "@/lib/utils";
import { Pagination } from "@/components/pagination";

const PAGE_SIZE = 50;

export default async function AdminAudit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const page = clampPage((await searchParams).page);
  const [t, format] = await Promise.all([getTranslations("admin"), getFormatter()]);
  const supabase = await createClient();
  const { data, count } = await supabase
    .from("audit_logs")
    .select("id, action, actor_id, target_type, target_id, created_at", { count: "estimated" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    .returns<{ id: number; action: string; actor_id: string | null; target_type: string | null; target_id: string | null; created_at: string }[]>();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("nav.audit")}</h1>
      {!data?.length ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="p-3 text-start">{t("when")}</th>
                <th scope="col" className="p-3 text-start">{t("action")}</th>
                <th scope="col" className="p-3 text-start">{t("actor")}</th>
                <th scope="col" className="p-3 text-start">{t("target")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap p-3 text-xs">{format.dateTime(new Date(a.created_at), { dateStyle: "short", timeStyle: "medium" })}</td>
                  <td className="p-3 font-mono text-xs">{a.action}</td>
                  <td className="p-3 font-mono text-xs">{a.actor_id?.slice(0, 8) ?? "system"}</td>
                  <td className="p-3 font-mono text-xs">{a.target_type ? `${a.target_type}:${a.target_id ?? ""}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} total={count ?? 0} pageSize={PAGE_SIZE} hrefFor={(p) => `/admin/audit?page=${p}`} />
    </div>
  );
}
