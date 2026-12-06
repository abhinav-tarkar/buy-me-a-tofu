"use client";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import { updateProfileAction, type FormState } from "../actions";
import { ImageUpload } from "@/components/image-upload";
import { FieldError, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import type { Profile, ProfileLink } from "@/lib/types";

export function ProfileForm({ profile }: { profile: Profile }) {
  const t = useTranslations("dashboard.profileForm");
  const tc = useTranslations("common");
  const [state, action] = useActionState<FormState, FormData>(updateProfileAction, { status: "idle" });
  const [links, setLinks] = useState<(ProfileLink & { key: number })[]>(
    (profile.links ?? []).map((l, i) => ({ ...l, key: i })),
  );
  const [nextKey, setNextKey] = useState(links.length);
  const fe = state.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-6" noValidate>
      {state.status === "ok" ? <Alert tone="success">{t("saved")}</Alert> : null}
      {state.status === "error" ? <Alert tone="danger">{state.message === "invalid" ? t("invalid") : tc("error")}</Alert> : null}

      <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
        <ImageUpload userId={profile.id} name="avatar_url" kind="avatar" label={t("avatar")} initialUrl={profile.avatar_url} />
        <ImageUpload userId={profile.id} name="cover_url" kind="cover" label={t("cover")} initialUrl={profile.cover_url} />
      </div>

      <div className="space-y-1">
        <Label htmlFor="display_name">{t("displayName")}</Label>
        <Input id="display_name" name="display_name" required maxLength={60} defaultValue={profile.display_name} aria-invalid={Boolean(fe.display_name)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="bio">{t("bio")}</Label>
        <Input id="bio" name="bio" maxLength={160} defaultValue={profile.bio} aria-describedby="bio-hint" />
        <FieldHint id="bio-hint">{t("bioHint")}</FieldHint>
      </div>
      <div className="space-y-1">
        <Label htmlFor="description">{t("description")}</Label>
        <Textarea id="description" name="description" rows={6} maxLength={2000} defaultValue={profile.description} aria-describedby="desc-hint" />
        <FieldHint id="desc-hint">{t("descriptionHint")}</FieldHint>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("links")}</legend>
        {links.map((l) => (
          <div key={l.key} className="flex gap-2">
            <Input name="linkLabel" aria-label={t("linkLabel")} placeholder={t("linkLabel")} maxLength={40} defaultValue={l.label} className="w-36 shrink-0" />
            <Input name="linkUrl" type="url" aria-label="URL" placeholder={t("linkUrl")} maxLength={300} defaultValue={l.url} />
            <Button variant="ghost" size="icon" aria-label={t("remove")} onClick={() => setLinks(links.filter((x) => x.key !== l.key))}>
              <X aria-hidden="true" />
            </Button>
          </div>
        ))}
        {fe.links ? <FieldError>{t("invalid")}</FieldError> : null}
        {links.length < 8 ? (
          <Button variant="outline" size="sm" onClick={() => {
              setLinks([...links, { label: "", url: "", key: nextKey }]);
              setNextKey(nextKey + 1);
            }}>
            <Plus aria-hidden="true" /> {t("addLink")}
          </Button>
        ) : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="suggested_amount">{t("suggestedAmount")}</Label>
          <Input
            id="suggested_amount"
            name="suggested_amount"
            inputMode="decimal"
            defaultValue={String(profile.suggested_amount_paise / 100)}
            aria-invalid={Boolean(fe.suggested_amount_paise)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="presets">{t("presets")}</Label>
          <Input
            id="presets"
            name="presets"
            defaultValue={profile.preset_amounts_paise.map((p) => p / 100).join(", ")}
            aria-describedby="presets-hint"
            aria-invalid={Boolean(fe.preset_amounts_paise)}
          />
          <FieldHint id="presets-hint">{t("presetsHint")}</FieldHint>
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="thank_you_message">{t("thankYou")}</Label>
        <Textarea id="thank_you_message" name="thank_you_message" rows={2} maxLength={280} defaultValue={profile.thank_you_message} aria-describedby="ty-hint" />
        <FieldHint id="ty-hint">{t("thankYouHint")}</FieldHint>
      </div>

      <div className="space-y-1">
        <Label htmlFor="accent">{t("accent")}</Label>
        <Select id="accent" name="accent" defaultValue={profile.accent} className="max-w-xs">
          <option value="amber">Amber</option>
          <option value="green">Green</option>
          <option value="rose">Rose</option>
          <option value="blue">Blue</option>
          <option value="violet">Violet</option>
        </Select>
      </div>

      <SubmitButton size="lg" pendingText={tc("saving")}>{tc("save")}</SubmitButton>
    </form>
  );
}
