"use client";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TofuMark } from "@/components/logo";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  const tc = useTranslations("common");
  useEffect(() => {
    console.error(JSON.stringify({ level: "error", msg: "client_render_error", digest: error.digest }));
  }, [error]);
  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
      <TofuMark className="size-20 opacity-80" />
      <h1 className="mt-6 text-3xl font-bold">{t("errorTitle")}</h1>
      <p className="mt-2 text-muted-foreground">{t("errorBody")}</p>
      {error.digest ? <p className="mt-2 font-mono text-xs text-muted-foreground">#{error.digest}</p> : null}
      <Button className="mt-6" onClick={reset}>{tc("tryAgain")}</Button>
    </div>
  );
}
