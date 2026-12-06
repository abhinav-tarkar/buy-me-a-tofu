/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ExternalLink, Heart } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { SupportForm } from "@/components/support-form";
import { TranslatableText } from "@/components/translatable-text";
import { ReportForm } from "@/components/report-form";
import { CopyButton } from "@/components/copy-button";
import { QrCode } from "@/components/qr-code";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { getPublicProfile, getRecentSupporters } from "@/lib/data/public";
import { siteUrl, translationApiEnabled } from "@/lib/env";
import { usernameSchema } from "@/lib/validation";
import { DEFAULT_PRESETS_PAISE } from "@/lib/money";
import type { Profile } from "@/lib/types";

type Params = { params: Promise<{ username: string }> };

const COVER_GRADIENT: Record<string, string> = {
  amber: "from-amber-200 via-orange-100 to-yellow-100 dark:from-amber-900/60 dark:via-orange-950 dark:to-stone-900",
  green: "from-emerald-200 via-lime-100 to-teal-100 dark:from-emerald-900/60 dark:via-emerald-950 dark:to-stone-900",
  rose: "from-rose-200 via-pink-100 to-orange-100 dark:from-rose-900/60 dark:via-rose-950 dark:to-stone-900",
  blue: "from-sky-200 via-blue-100 to-cyan-100 dark:from-sky-900/60 dark:via-sky-950 dark:to-stone-900",
  violet: "from-violet-200 via-purple-100 to-fuchsia-100 dark:from-violet-900/60 dark:via-violet-950 dark:to-stone-900",
};

async function load(username: string): Promise<Profile | null> {
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) return null;
  try {
    return await getPublicProfile(parsed.data);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username } = await params;
  const profile = await load(username);
  if (!profile) return { title: "Not found", robots: { index: false } };
  const name = profile.display_name || profile.username!;
  return {
    title: `Buy ${name} a tofu`,
    description: profile.bio || `Support ${name} on Buy Me a Tofu.`,
    alternates: { canonical: `/${profile.username}` },
    openGraph: { title: `Buy ${name} a tofu`, description: profile.bio, images: profile.avatar_url ? [profile.avatar_url] : undefined },
  };
}

export default async function CreatorPage({ params }: Params) {
  const { username } = await params;
  const profile = await load(username);
  if (!profile || !profile.username) notFound();

  const [t, ts, format, supporters] = await Promise.all([
    getTranslations("profile"),
    getTranslations("support"),
    getFormatter(),
    getRecentSupporters(profile.id).catch(() => []),
  ]);
  const name = profile.display_name || profile.username;
  const pageUrl = `${siteUrl()}/${profile.username}`;
  const apiTranslate = translationApiEnabled();
  const presets = profile.preset_amounts_paise?.length ? profile.preset_amounts_paise : DEFAULT_PRESETS_PAISE;

  return (
    <div className="pb-16">
      <div className={`h-40 w-full bg-gradient-to-br sm:h-56 ${COVER_GRADIENT[profile.accent] ?? COVER_GRADIENT.amber}`}>
        {profile.cover_url ? (
          <img src={profile.cover_url} alt="" className="h-full w-full object-cover" fetchPriority="high" />
        ) : null}
      </div>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end">
            <Avatar src={profile.avatar_url} name={name} accent={profile.accent} size={112} className="border-4 border-background" />
            <div className="min-w-0 pb-1">
              <h1 className="text-3xl font-bold tracking-tight" dir="auto">{name}</h1>
              <p className="text-muted-foreground">@{profile.username}</p>
            </div>
          </div>
          {profile.bio ? <p className="mt-4 text-lg" dir="auto">{profile.bio}</p> : null}
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Heart aria-hidden="true" className="size-4 text-primary" />
            {t("supporters", { count: profile.supporter_count })}
          </p>

          {profile.links?.length ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("links")}>
              {profile.links.map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow ugc"
                    className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm hover:bg-muted"
                  >
                    {l.label} <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}

          {profile.description ? (
            <section className="mt-8" aria-labelledby="about">
              <h2 id="about" className="text-xl font-semibold">{t("about")}</h2>
              <TranslatableText text={profile.description} apiEnabled={apiTranslate} className="mt-3 text-pretty leading-relaxed" />
            </section>
          ) : null}

          <section className="mt-10" aria-labelledby="recent">
            <h2 id="recent" className="text-xl font-semibold">{t("recentSupport")}</h2>
            {supporters.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed p-6 text-center text-muted-foreground">{t("noSupportYet")}</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {supporters.map((s, i) => (
                  <li key={`${s.createdAt}-${i}`} className="rounded-xl border bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium" dir="auto">{t("boughtTofu", { name: s.name ?? t("someone") })}</p>
                      <time className="shrink-0 text-xs text-muted-foreground" dateTime={s.createdAt}>
                        {format.relativeTime(new Date(s.createdAt))}
                      </time>
                    </div>
                    {s.message ? <TranslatableText text={s.message} apiEnabled={apiTranslate} className="mt-2 text-sm" /> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="mt-10">
            <ReportForm username={profile.username} />
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:mt-8 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl" dir="auto">{ts("title", { name })}</CardTitle>
            </CardHeader>
            <CardContent>
              {profile.payment_mode ? (
                <SupportForm
                  username={profile.username}
                  mode={profile.payment_mode}
                  presetsPaise={presets}
                  suggestedPaise={profile.suggested_amount_paise}
                />
              ) : (
                <Alert>{t("notAccepting")}</Alert>
              )}
            </CardContent>
          </Card>
          <Card className="mt-4">
            <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
              <QrCode value={pageUrl} size={96} label={t("share")} />
              <div className="min-w-0 space-y-2">
                <p className="text-sm font-medium">{t("share")}</p>
                <p className="truncate font-mono text-xs text-muted-foreground" dir="ltr">{pageUrl.replace(/^https?:\/\//, "")}</p>
                <CopyButton value={pageUrl} />
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
