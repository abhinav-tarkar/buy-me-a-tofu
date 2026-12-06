import { getFormatter, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { pingDatabase } from "@/lib/health";
import { formatMoney } from "@/lib/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Stats = {
  total_users: number; total_creators: number; suspended_users: number; successful_count: number;
  successful_paise: number; pending_count: number; failed_count: number; refunded_count: number;
  open_reports: number; contributions_last_24h: number;
};

export default async function AdminOverview() {
  const [t, format] = await Promise.all([getTranslations("admin"), getFormatter()]);
  const supabase = await createClient();
  const { data } = await supabase.rpc("platform_stats").maybeSingle<Stats>();

  const db = await pingDatabase();

  const s = data;
  const tiles = s
    ? [
        [t("stats.users"), format.number(Number(s.total_users))],
        [t("stats.creators"), format.number(Number(s.total_creators))],
        [t("stats.volume"), formatMoney(Number(s.successful_paise))],
        [t("stats.last24h"), format.number(Number(s.contributions_last_24h))],
        [t("stats.successful"), format.number(Number(s.successful_count))],
        [t("stats.pending"), format.number(Number(s.pending_count))],
        [t("stats.failed"), format.number(Number(s.failed_count))],
        [t("stats.refunded"), format.number(Number(s.refunded_count))],
        [t("stats.openReports"), format.number(Number(s.open_reports))],
        [t("stats.suspended"), format.number(Number(s.suspended_users))],
      ]
    : [];

  const config: [string, boolean][] = [
    ["NEXT_PUBLIC_SITE_URL", Boolean(process.env.NEXT_PUBLIC_SITE_URL)],
    ["SUPABASE_SERVICE_ROLE_KEY", Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)],
    ["ENCRYPTION_KEY", Boolean(process.env.ENCRYPTION_KEY)],
    ["IP_HASH_SALT", Boolean(process.env.IP_HASH_SALT)],
    ["LIBRETRANSLATE_URL (optional)", Boolean(process.env.LIBRETRANSLATE_URL)],
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-card p-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t("health")}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="flex items-center justify-between">
              {t("database")}
              <Badge tone={db.ok ? "success" : "danger"}>{db.ok ? `${t("healthy")} · ${t("latency", { ms: db.latencyMs })}` : t("unhealthy")}</Badge>
            </p>
            <p className="text-xs text-muted-foreground">GET /api/health</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("config")}</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {config.map(([name, ok]) => (
                <li key={name} className="flex items-center justify-between gap-3">
                  <code className="text-xs">{name}</code>
                  <Badge tone={ok ? "success" : "warning"}>{ok ? t("configured") : t("missing")}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
