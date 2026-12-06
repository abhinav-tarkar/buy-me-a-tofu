import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export async function Pagination({
  page,
  total,
  pageSize,
  hrefFor,
}: {
  page: number;
  total: number;
  pageSize: number;
  hrefFor: (page: number) => string;
}) {
  const t = await getTranslations("common");
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const prev = page > 1 ? hrefFor(page - 1) : null;
  const next = page < pages ? hrefFor(page + 1) : null;
  return (
    <nav aria-label={t("pagination")} className="mt-8 flex items-center justify-between gap-3">
      {prev ? (
        <Link href={prev} className={buttonVariants({ variant: "outline", size: "sm" })} rel="prev">
          <ChevronLeft aria-hidden="true" className="rtl:rotate-180" /> {t("previous")}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted-foreground">{t("pageOf", { page, total: pages })}</span>
      {next ? (
        <Link href={next} className={cn(buttonVariants({ variant: "outline", size: "sm" }))} rel="next">
          {t("next")} <ChevronRight aria-hidden="true" className="rtl:rotate-180" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
