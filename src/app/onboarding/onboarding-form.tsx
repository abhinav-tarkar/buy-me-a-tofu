"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { becomeCreatorAction, type OnboardingState } from "./actions";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function OnboardingForm({ siteHost, defaultName }: { siteHost: string; defaultName: string }) {
  const t = useTranslations("onboarding");
  const [state, action] = useActionState<OnboardingState, FormData>(becomeCreatorAction, { status: "idle" });
  return (
    <form action={action} className="space-y-4" noValidate>
      <div className="space-y-1">
        <Label htmlFor="username">{t("username")}</Label>
        <div className="flex items-center overflow-hidden rounded-xl border border-input bg-card focus-within:ring-2 focus-within:ring-ring" dir="ltr">
          <span className="ps-4 text-sm text-muted-foreground">{siteHost}/</span>
          <input
            id="username"
            name="username"
            required
            minLength={3}
            maxLength={30}
            pattern="[a-z0-9][a-z0-9_\-]{1,28}[a-z0-9]"
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            defaultValue={state.username}
            aria-describedby="username-hint"
            aria-invalid={state.status === "error"}
            className="h-11 min-w-0 flex-1 bg-transparent pe-4 text-base outline-none sm:text-sm"
          />
        </div>
        <FieldHint id="username-hint">{t("usernameHint")}</FieldHint>
      </div>
      <div className="space-y-1">
        <Label htmlFor="displayName">{t("displayName")}</Label>
        <Input id="displayName" name="displayName" maxLength={60} defaultValue={defaultName} />
      </div>
      <FieldError>{state.error ? t(state.error) : null}</FieldError>
      <SubmitButton size="lg" className="w-full">{t("submit")}</SubmitButton>
    </form>
  );
}
