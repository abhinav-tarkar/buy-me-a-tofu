"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Languages } from "lucide-react";
import { localeNames, offeredLocales } from "@/i18n/config";
import { setLocaleAction } from "@/app/actions/preferences";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Nothing to choose while only one language is complete.
  if (offeredLocales.length < 2) return null;

  return (
    <label className={cn("relative inline-flex items-center", className)}>
      <span className="sr-only">{t("label")}</span>
      <Languages className="pointer-events-none absolute start-2.5 size-4 text-muted-foreground" aria-hidden="true" />
      <select
        value={locale}
        disabled={pending}
        data-testid="language-switcher"
        onChange={(e) => {
          const next = e.target.value;
          startTransition(async () => {
            await setLocaleAction(next);
            router.refresh();
          });
        }}
        className="h-9 appearance-none rounded-full border bg-card ps-8 pe-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {offeredLocales.map((l) => (
          <option key={l} value={l} lang={l}>
            {localeNames[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
