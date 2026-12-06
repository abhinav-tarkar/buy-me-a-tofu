"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Flag } from "lucide-react";
import { reportCreatorAction, type ReportState } from "@/app/[username]/actions";
import { Label, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

const REASONS = ["spam", "scam", "impersonation", "hate", "sexual", "illegal", "other"] as const;

export function ReportForm({ username }: { username: string }) {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const [state, action] = useActionState<ReportState, FormData>(reportCreatorAction, { status: "idle" });

  return (
    <details className="rounded-xl border bg-card px-5 py-4 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 text-muted-foreground">
        <Flag aria-hidden="true" className="size-4" /> {t("reportTitle")}
      </summary>
      {state.status === "ok" ? (
        <Alert tone="success" className="mt-4">{t("reportThanks")}</Alert>
      ) : (
        <form action={action} className="mt-4 space-y-3">
          <p className="text-muted-foreground">{t("reportIntro")}</p>
          <input type="hidden" name="username" value={username} />
          <div className="space-y-1">
            <Label htmlFor="report-reason">{t("reportReason")}</Label>
            <Select id="report-reason" name="reason" required defaultValue="scam">
              {REASONS.map((r) => (
                <option key={r} value={r}>{t(`reasons.${r}`)}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-details">{t("reportDetails")}</Label>
            <Textarea id="report-details" name="details" maxLength={1000} rows={3} />
          </div>
          {state.status === "error" || state.status === "rate_limited" ? <Alert tone="danger">{tc("error")}</Alert> : null}
          <SubmitButton variant="outline" size="sm">{t("reportSubmit")}</SubmitButton>
        </form>
      )}
    </details>
  );
}
