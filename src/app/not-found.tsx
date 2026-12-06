import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { TofuMark } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";

export default async function NotFound() {
  const [t, tc] = await Promise.all([getTranslations("errors"), getTranslations("common")]);
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
      <TofuMark className="size-20 opacity-80" />
      <h1 className="mt-6 text-3xl font-bold">{t("notFoundTitle")}</h1>
      <p className="mt-2 text-muted-foreground">{t("notFoundBody")}</p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>{tc("goHome")}</Link>
    </div>
  );
}
