"use client";
import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  forgotPasswordAction,
  loginAction,
  resetPasswordAction,
  signupAction,
  type AuthState,
} from "@/app/(auth)/actions";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

const initial: AuthState = { status: "idle" };

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(loginAction, initial);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1">
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} aria-invalid={state.error === "emailInvalid"} />
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t("password")}</Label>
          <Link href="/forgot-password" className="text-sm text-primary hover:underline">{t("forgot")}</Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <FieldError>{state.error ? t(state.error) : null}</FieldError>
      <SubmitButton className="w-full" size="lg">{t("loginButton")}</SubmitButton>
    </form>
  );
}

export function SignupForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(signupAction, initial);
  if (state.status === "ok") {
    return (
      <Alert tone="success">
        <p className="font-semibold">{t("checkEmailTitle")}</p>
        <p>{t("checkEmailBody")}</p>
      </Alert>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1">
        <Label htmlFor="displayName">{t("displayName")}</Label>
        <Input id="displayName" name="displayName" autoComplete="name" maxLength={60} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} aria-invalid={state.error === "emailInvalid"} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="password">{t("password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={72}
          required
          aria-describedby="password-hint"
          aria-invalid={state.error === "weakPassword"}
        />
        <FieldHint id="password-hint">{t("passwordHint")}</FieldHint>
      </div>
      <FieldError>{state.error ? t(state.error) : null}</FieldError>
      <SubmitButton className="w-full" size="lg">{t("signupButton")}</SubmitButton>
      <p className="text-center text-xs text-muted-foreground">
        <Link href="/terms" className="underline">{t("acceptTerms")}</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(forgotPasswordAction, initial);
  if (state.status === "ok") return <Alert tone="success">{t("resetSent")}</Alert>;
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1">
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <FieldError>{state.error ? t(state.error) : null}</FieldError>
      <SubmitButton className="w-full" size="lg">{t("sendReset")}</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const tn = useTranslations("nav");
  const [state, action] = useActionState(resetPasswordAction, initial);
  if (state.status === "ok") {
    return (
      <div className="space-y-4">
        <Alert tone="success">{t("passwordUpdated")}</Alert>
        <Link href="/dashboard" className="text-primary hover:underline">{tn("dashboard")}</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1">
        <Label htmlFor="password">{t("newPassword")}</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required aria-describedby="password-hint" />
        <FieldHint id="password-hint">{t("passwordHint")}</FieldHint>
      </div>
      <FieldError>{state.error ? t(state.error) : null}</FieldError>
      <SubmitButton className="w-full" size="lg">{t("updatePassword")}</SubmitButton>
    </form>
  );
}
