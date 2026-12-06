import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { CircleCheck, Clock, RotateCcw, XCircle } from "lucide-react";
import { getPublicReceipt } from "@/lib/data/public";
import { isValidReference } from "@/lib/reference";
import { formatMoney } from "@/lib/money";
import { Badge, statusTone } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusPoller } from "@/components/status-poller";
import { PrintButton } from "@/components/print-button";
import { intlLocale, type Locale } from "@/i18n/config";

export const metadata: Metadata = { title: "Receipt", robots: { index: false, follow: false } };

export default async function ReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  if (!isValidReference(reference)) notFound();
  const { data: r } = await getPublicReceipt(reference);
  if (!r || !r.creator) notFound();

  const [t, format, locale] = await Promise.all([getTranslations("receipt"), getFormatter(), getLocale()]);
  const money = formatMoney(r.amount_paise, intlLocale[locale as Locale] ?? "en-IN");
  const creatorName = r.creator.display_name || r.creator.username;

  const awaitingCreator = r.status === "pending" && r.mode === "upi_direct";
  const heading =
    r.status === "successful" ? t("thankYouTitle")
    : r.status === "refunded" ? t("refundedTitle")
    : r.status === "failed" ? t("failedTitle")
    : awaitingCreator ? t("awaitingCreatorTitle")
    : t("pendingTitle");
  const Icon = r.status === "successful" ? CircleCheck : r.status === "failed" ? XCircle : r.status === "refunded" ? RotateCcw : Clock;

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <StatusPoller reference={r.reference} initialStatus={r.status} />
      <div className="text-center" aria-live="polite">
        <Icon
          aria-hidden="true"
          className={`mx-auto size-14 ${r.status === "successful" ? "text-success" : r.status === "failed" ? "text-danger" : "text-warning"}`}
        />
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{heading}</h1>
        <p className="mt-2 text-muted-foreground">
          {r.status === "successful"
            ? r.creator.thank_you_message || t("thankYouBody")
            : r.status === "failed"
              ? t("failedBody")
              : r.status === "pending"
                ? awaitingCreator
                  ? t("awaitingCreatorBody")
                  : t("pendingBody")
                : null}
        </p>
      </div>

      <Card className="mt-8">
        <CardContent className="pt-5 sm:pt-6">
          <h2 className="text-lg font-semibold">{t("receiptTitle")}</h2>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt className="text-muted-foreground">{t("reference")}</dt>
            <dd className="font-mono font-semibold" dir="ltr">{r.reference}</dd>
            <dt className="text-muted-foreground">{t("amount")}</dt>
            <dd className="font-semibold">{money}</dd>
            <dt className="text-muted-foreground">{t("creator")}</dt>
            <dd><Link className="underline-offset-2 hover:underline" href={`/${r.creator.username}`}>{creatorName}</Link></dd>
            <dt className="text-muted-foreground">{t("date")}</dt>
            <dd>{format.dateTime(new Date(r.paid_at ?? r.created_at), { dateStyle: "medium", timeStyle: "short" })}</dd>
            <dt className="text-muted-foreground">{t("status")}</dt>
            <dd><Badge tone={statusTone(r.status)}>{t(`statuses.${r.status}`)}</Badge></dd>
            <dt className="text-muted-foreground">{t("method")}</dt>
            <dd>{t(`methods.${r.mode}`)}</dd>
            {r.provider_payment_id ? (
              <>
                <dt className="text-muted-foreground">{t("paymentId")}</dt>
                <dd className="break-all font-mono text-xs" dir="ltr">{r.provider_payment_id}</dd>
              </>
            ) : null}
          </dl>
          <p className="mt-5 text-xs text-muted-foreground">{t("keepReference")}</p>
        </CardContent>
      </Card>

      <div className="no-print mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <PrintButton label={t("print")} />
        <Link href={`/${r.creator.username}`} className={buttonVariants({ variant: r.status === "failed" ? "default" : "ghost" })}>
          {r.status === "failed" ? t("tryAgain") : t("backToCreator", { name: creatorName })}
        </Link>
      </div>
    </div>
  );
}
