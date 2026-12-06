import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { TofuMark } from "@/components/logo";
import { contactEmail, githubUrl } from "@/lib/env";

export async function SiteFooter() {
  const [t, tc] = await Promise.all([getTranslations("footer"), getTranslations("common")]);
  return (
    <footer className="mt-auto border-t bg-muted/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <TofuMark className="size-10" />
          <div>
            <p className="font-semibold">{tc("appName")}</p>
            <p className="text-sm text-muted-foreground">{tc("tagline")}</p>
            <p className="mt-2 text-xs text-muted-foreground">{t("license")}</p>
          </div>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link className="hover:underline" href="/privacy">{t("privacy")}</Link>
          <Link className="hover:underline" href="/terms">{t("terms")}</Link>
          <a className="hover:underline" href={`mailto:${contactEmail()}`}>{t("contact")}</a>
          <a className="hover:underline" href={githubUrl()} rel="noopener noreferrer" target="_blank">{t("github")}</a>
        </nav>
      </div>
    </footer>
  );
}
