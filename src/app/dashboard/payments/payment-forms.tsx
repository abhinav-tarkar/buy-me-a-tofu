"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { saveRazorpayAction, saveUpiAction, type FormState } from "../actions";
import { FieldHint, Input, Label } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

function messageFor(state: FormState, t: ReturnType<typeof useTranslations>, tc: ReturnType<typeof useTranslations>) {
  if (state.status === "ok") return <Alert tone="success">{t("saved")}</Alert>;
  if (state.status !== "error") return null;
  const text = state.message === "verify_failed" ? t("verifyFailed") : tc("error");
  return <Alert tone="danger">{text}</Alert>;
}

export function RazorpayForm({ keyId, hasSecret, hasWebhookSecret }: { keyId: string; hasSecret: boolean; hasWebhookSecret: boolean }) {
  const t = useTranslations("dashboard.payments");
  const tc = useTranslations("common");
  const [state, action] = useActionState<FormState, FormData>(saveRazorpayAction, { status: "idle" });
  return (
    <form action={action} className="space-y-4" noValidate autoComplete="off">
      {messageFor(state, t, tc)}
      <div className="space-y-1">
        <Label htmlFor="keyId">{t("keyId")}</Label>
        <Input id="keyId" name="keyId" defaultValue={keyId} placeholder="rzp_live_…" required spellCheck={false} dir="ltr" />
      </div>
      <div className="space-y-1">
        <Label htmlFor="keySecret">{t("keySecret")}</Label>
        <Input id="keySecret" name="keySecret" type="password" autoComplete="new-password" placeholder={hasSecret ? "••••••••" : ""} dir="ltr" />
        {hasSecret ? <FieldHint>{t("secretSaved")}</FieldHint> : null}
      </div>
      <div className="space-y-1">
        <Label htmlFor="webhookSecret">{t("webhookSecret")}</Label>
        <Input id="webhookSecret" name="webhookSecret" type="password" autoComplete="new-password" placeholder={hasWebhookSecret ? "••••••••" : ""} dir="ltr" />
        {hasWebhookSecret ? <FieldHint>{t("secretSaved")}</FieldHint> : null}
      </div>
      <SubmitButton pendingText={tc("saving")}>{t("verify")}</SubmitButton>
    </form>
  );
}

export function UpiForm({ vpa, payeeName }: { vpa: string; payeeName: string }) {
  const t = useTranslations("dashboard.payments");
  const tc = useTranslations("common");
  const [state, action] = useActionState<FormState, FormData>(saveUpiAction, { status: "idle" });
  return (
    <form action={action} className="space-y-4" noValidate>
      {messageFor(state, t, tc)}
      <div className="space-y-1">
        <Label htmlFor="vpa">{t("upiVpa")}</Label>
        <Input id="vpa" name="vpa" defaultValue={vpa} placeholder="yourname@okaxis" required spellCheck={false} dir="ltr" aria-describedby="vpa-hint" />
        <FieldHint id="vpa-hint">{t("upiVpaHint")}</FieldHint>
      </div>
      <div className="space-y-1">
        <Label htmlFor="payeeName">{t("upiPayee")}</Label>
        <Input id="payeeName" name="payeeName" defaultValue={payeeName} maxLength={60} required />
      </div>
      <SubmitButton variant="secondary" pendingText={tc("saving")}>{t("saveUpi")}</SubmitButton>
    </form>
  );
}
