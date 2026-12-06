import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Pagination } from "@/components/pagination";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { EXPLORE_PAGE_SIZE, exploreCreators, sanitizeSearch } from "@/lib/data/public";
import { clampPage, firstParam } from "@/lib/utils";
import { logger } from "@/lib/logger";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("explore");
  return { title: t("title"), description: t("subtitle") };
}

export default async function ExplorePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const t = await getTranslations("explore");
  const tc = await getTranslations("common");
  const q = sanitizeSearch(firstParam(sp.q) ?? "");
  const page = clampPage(sp.page, 500);

  let result: Awaited<ReturnType<typeof exploreCreators>> | null = null;
  try {
    result = await exploreCreators(q, page);
  } catch (error) {
    logger.error("explore_failed", { error });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("subtitle")}</p>

      <form role="search" action="/explore" className="mt-6 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">{t("searchLabel")}</label>
        <Input id="q" name="q" type="search" defaultValue={q} placeholder={t("searchPlaceholder")} maxLength={60} />
        <Button type="submit" variant="secondary" aria-label={tc("search")}>
          <Search aria-hidden="true" />
        </Button>
      </form>

      {!result ? (
        <Alert tone="danger" className="mt-8">{tc("error")}</Alert>
      ) : result.creators.length === 0 ? (
        <p className="mt-12 rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          {q ? t("noResults") : t("empty")}
        </p>
      ) : (
        <>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.creators.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/${c.username}`}
                  className="flex h-full items-start gap-4 rounded-xl border bg-card p-5 transition-colors hover:border-primary"
                >
                  <Avatar src={c.avatar_url} name={c.display_name || c.username || "?"} accent={c.accent} size={56} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.display_name || c.username}</p>
                    <p className="truncate text-sm text-muted-foreground">@{c.username}</p>
                    {c.bio ? <p className="mt-1 line-clamp-2 text-sm" dir="auto">{c.bio}</p> : null}
                    <p className="mt-2 text-xs text-muted-foreground">{t("supporters", { count: c.supporter_count })}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            total={result.total}
            pageSize={EXPLORE_PAGE_SIZE}
            hrefFor={(p) => `/explore?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) }).toString()}`}
          />
        </>
      )}
    </div>
  );
}
