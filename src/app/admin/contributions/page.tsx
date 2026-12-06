import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/money";
import { isValidReference } from "@/lib/reference";
import { clampPage, cn, firstParam } from "@/lib/utils";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Pagination } from "@/components/pagination";

const PAGE_SIZE = 30;
const STATUSES = ["pending", "successful", "failed", "refunded"] as const;

export default async function AdminContributions({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const page = clampPage(sp.page);
  const statusParam = firstParam(sp.status);
  const status = (STATUSES as readonly string[]).includes(statusParam ?? "") ? statusParam! : null;
  const refRaw = (firstParam(sp.ref) ?? "").trim().toUpperCase();
  const ref = isValidReference(refRaw) ? refRaw : "";
  const [t, tr, format] = await Promise.all([getTranslations("admin"), getTranslations("receipt"), getFormatter()]);

  const supabase = await createClient();
  let q = supabase
    .from("contributions")
    .select("id, reference, amount_paise, status, mode, verification, failure_reason, created_at, creator:profiles!contributions_creator_id_fkey(username)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) q = q.eq("status", status);
  if (ref) q = q.eq("reference", ref);
  const { data, count } = await q.returns<
    { id: string; reference: string; amount_paise: number; status: string; mode: string; verification: string | null; failure_reason: string | null; created_at: string; creator: { username: string | null } | null }[]
  >();
  const href = (p: number, s: string | null = status) =>
    `/admin/contributions?${new URLSearchParams({ ...(s ? { status: s } : {}), ...(ref ? { ref } : {}), page: String(p) })}`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("nav.contributions")}</h1>
      {status === "refunded" ? <Alert>{t("refundNote")}</Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        {[null, ...STATUSES].map((s) => (
          <Link key={s ?? "all"} href={href(1, s)} className={cn(buttonVariants({ variant: status === s ? "default" : "outline", size: "sm" }))}>
            {s ? tr(`statuses.${s}`) : "All"}
          </Link>
        ))}
        <form action="/admin/contributions" className="ms-auto flex gap-2">
          <Input name="ref" placeholder="TOFU-XXXX-XXXX-XXXX" defaultValue={ref} aria-label="Reference" className="h-9 w-56 font-mono" />
          <Button type="submit" size="sm" variant="secondary">Find</Button>
        </form>
      </div>
      {!data?.length ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-start text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="p-3 text-start">Reference</th>
                <th scope="col" className="p-3 text-start">Creator</th>
                <th scope="col" className="p-3 text-end">Amount</th>
                <th scope="col" className="p-3 text-start">Status</th>
                <th scope="col" className="p-3 text-start">Method</th>
                <th scope="col" className="p-3 text-start">{t("when")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.map((c) => (
                <tr key={c.id}>
                  <td className="p-3 font-mono text-xs"><Link className="hover:underline" href={`/receipt/${c.reference}`}>{c.reference}</Link></td>
                  <td className="p-3">{c.creator?.username ? `@${c.creator.username}` : "—"}</td>
                  <td className="p-3 text-end font-semibold">{formatMoney(c.amount_paise)}</td>
                  <td className="p-3">
                    <Badge tone={statusTone(c.status)}>{tr(`statuses.${c.status as "pending"}`)}</Badge>
                    {c.failure_reason ? <span className="ms-2 text-xs text-muted-foreground">{c.failure_reason}</span> : null}
                  </td>
                  <td className="p-3 text-xs">{c.mode}{c.verification ? ` · ${c.verification}` : ""}</td>
                  <td className="p-3 text-xs">{format.dateTime(new Date(c.created_at), { dateStyle: "short", timeStyle: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} total={count ?? 0} pageSize={PAGE_SIZE} hrefFor={(p) => href(p)} />
    </div>
  );
}
