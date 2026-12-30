"use client";
import { useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Languages } from "lucide-react";

const never = () => () => {};

/**
 * Shows user-generated text exactly as written. Visitors can optionally
 * translate it into their browser's language; the original is never overwritten.
 * Uses the site's LibreTranslate endpoint if configured, otherwise opens
 * Google Translate in a new tab (no API key or cost).
 */
export function TranslatableText({
  text,
  apiEnabled,
  className,
}: {
  text: string;
  apiEnabled: boolean;
  className?: string;
}) {
  const t = useTranslations("profile");
  const locale = useLocale();
  const browserLocale = useSyncExternalStore(never, () => navigator.language || locale, () => locale);
  const [translated, setTranslated] = useState<string | null>(null);
  const [showing, setShowing] = useState<"original" | "translated">("original");
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");

  if (!text) return null;
  const target = browserLocale.split("-")[0]!.toLowerCase();
  const fallbackUrl = `https://translate.google.com/?sl=auto&tl=${encodeURIComponent(target)}&text=${encodeURIComponent(text.slice(0, 1500))}&op=translate`;

  async function onTranslate() {
    if (translated) {
      setShowing("translated");
      return;
    }
    setState("loading");
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, target }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { translatedText: string };
      setTranslated(data.translatedText);
      setShowing("translated");
      setState("idle");
    } catch {
      setState("error");
    }
  }

  return (
    <div className={className}>
      <p className="whitespace-pre-line break-words" lang={showing === "translated" ? locale : undefined} dir="auto">
        {showing === "translated" && translated ? translated : text}
      </p>
      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
        <Languages aria-hidden="true" className="size-3.5" />
        {showing === "translated" ? (
          <button type="button" className="underline-offset-2 hover:underline" onClick={() => setShowing("original")}>
            {t("showOriginal")}
          </button>
        ) : apiEnabled ? (
          <button type="button" className="underline-offset-2 hover:underline" onClick={onTranslate} disabled={state === "loading"}>
            {state === "loading" ? t("translating") : t("translate")}
          </button>
        ) : (
          <a className="underline-offset-2 hover:underline" href={fallbackUrl} target="_blank" rel="noopener noreferrer">
            {t("translate")}
          </a>
        )}
        {state === "error" ? <span role="status">{t("translateFailed")}</span> : null}
      </div>
    </div>
  );
}
