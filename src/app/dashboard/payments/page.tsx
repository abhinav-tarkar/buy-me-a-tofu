import { getFormatter, getTranslations } from "next-intl/server";
import { requireCreator } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/copy-button";
import { RazorpayForm, UpiForm } from "./payment-forms";

export default async function PaymentsPage() {
  const user = await requireCreator();
  const [t, format] = await Promise.all([getTranslations("dashboard.payments"), getFormatter()]);

  // Service client is used ONLY to read this creator's own non-secret fields.
  const { data: account } = await createAdminClient()
    .from("payment_accounts")
    .select("razorpay_key_id, razorpay_key_secret_enc, razorpay_webhook_secret_enc, razorpay_verified_at, upi_vpa, upi_payee_name, webhook_token")
    .eq("creator_id", user.id)
    .maybeSingle<{
      razorpay_key_id: string | null;
      razorpay_key_secret_enc: string | null;
      razorpay_webhook_secret_enc: string | null;
      razorpay_verified_at: string | null;
      upi_vpa: string | null;
      upi_payee_name: string | null;
      webhook_token: string;
    }>();

  const mode = user.profile.payment_mode;
  const webhookUrl = account?.webhook_token ? `${siteUrl()}/api/webhooks/razorpay/${account.webhook_token}` : null;
  const isTestKey = account?.razorpay_key_id?.startsWith("rzp_test_");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-muted-foreground">{t("intro")}</p>
        <p className="mt-3">
          <Badge tone={mode ? "success" : "warning"}>
            {t("activeMode", { mode: mode === "razorpay" ? t("razorpay") : mode === "upi_direct" ? t("upiDirect") : t("notConfigured") })}
          </Badge>
        </p>
      </div>

      {mode === "razorpay" && isTestKey ? <Alert tone="warning">{t("testMode")}</Alert> : null}

      <Card className={mode === "razorpay" ? "border-primary" : undefined}>
        <CardHeader>
          <CardTitle>{t("razorpay")}</CardTitle>
          <CardDescription>{t("razorpayDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <RazorpayForm
            keyId={account?.razorpay_key_id ?? ""}
            hasSecret={Boolean(account?.razorpay_key_secret_enc)}
            hasWebhookSecret={Boolean(account?.razorpay_webhook_secret_enc)}
          />
          {account?.razorpay_verified_at ? (
            <p className="text-sm text-success">{t("verified", { date: format.dateTime(new Date(account.razorpay_verified_at), { dateStyle: "medium" }) })}</p>
          ) : (
            <p className="text-sm text-muted-foreground">{t("notVerified")}</p>
          )}
          {webhookUrl ? (
            <div className="space-y-2 rounded-xl bg-muted p-4">
              <p className="text-sm font-medium">{t("webhookUrl")}</p>
              <p className="break-all font-mono text-xs" dir="ltr">{webhookUrl}</p>
              <CopyButton value={webhookUrl} />
              <p className="text-xs text-muted-foreground">{t("webhookUrlHint")}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className={mode === "upi_direct" ? "border-primary" : undefined}>
        <CardHeader>
          <CardTitle>{t("upiDirect")}</CardTitle>
          <CardDescription>{t("upiDirectDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <UpiForm vpa={account?.upi_vpa ?? ""} payeeName={account?.upi_payee_name ?? user.profile.display_name} />
        </CardContent>
      </Card>
    </div>
  );
}
