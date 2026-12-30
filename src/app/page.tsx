import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, BadgeCheck, BarChart3, Code2, GitFork, ReceiptText, MoonStar, Smartphone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { TofuMark } from "@/components/logo";
import { githubUrl } from "@/lib/env";

export default async function HomePage() {
  const t = await getTranslations("home");

  const steps = [
    { title: t("how1Title"), body: t("how1Body") },
    { title: t("how2Title"), body: t("how2Body") },
    { title: t("how3Title"), body: t("how3Body") },
  ];
  const features = [
    { Icon: Smartphone, title: t("f1Title"), body: t("f1Body") },
    { Icon: BadgeCheck, title: t("f2Title"), body: t("f2Body") },
    { Icon: ReceiptText, title: t("f3Title"), body: t("f3Body") },
    { Icon: MoonStar, title: t("f4Title"), body: t("f4Body") },
    { Icon: BarChart3, title: t("f5Title"), body: t("f5Body") },
    { Icon: Code2, title: t("f6Title"), body: t("f6Body") },
  ];
  const faqs = [1, 2, 3, 4, 5, 6].map((n) => ({
    q: t(`faq${n}q` as "faq1q"),
    a: t(`faq${n}a` as "faq1a"),
  }));

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-96 max-w-3xl rounded-full bg-primary-soft opacity-70 blur-3xl"
        />
        <div className="mx-auto flex max-w-6xl flex-col items-center px-4 pb-16 pt-14 text-center sm:pt-20">
          <TofuMark className="mb-6 size-20 animate-fade-up" />
          <h1 className="max-w-3xl text-balance text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl">
            {t("heroTitle")}
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-lg text-muted-foreground sm:text-xl">{t("heroSubtitle")}</p>
          <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
            <Link href="/signup" className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
              {t("ctaPrimary")} <ArrowRight aria-hidden="true" className="rtl:rotate-180" />
            </Link>
            <Link href="/explore" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}>
              {t("ctaSecondary")}
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{t("heroNote")}</p>
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how" className="border-y bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 id="how" className="text-center text-3xl font-bold tracking-tight">{t("howTitle")}</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-xl border bg-background p-6">
                <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section aria-labelledby="features" className="mx-auto max-w-6xl px-4 py-16">
        <h2 id="features" className="text-center text-3xl font-bold tracking-tight">{t("featuresTitle")}</h2>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ Icon, title, body }) => (
            <li key={title} className="rounded-xl border bg-card p-6">
              <Icon aria-hidden="true" className="size-6 text-primary" />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Benefits + UPI */}
      <section className="border-y bg-card">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2">
          <div aria-labelledby="benefits">
            <h2 id="benefits" className="text-2xl font-bold tracking-tight">{t("benefitsTitle")}</h2>
            <ul className="mt-6 space-y-4">
              {(["b1", "b2", "b3", "b4"] as const).map((k) => (
                <li key={k} className="flex gap-3">
                  <BadgeCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
                  <span>{t(k)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div aria-labelledby="upi" className="rounded-xl border bg-background p-6">
            <h2 id="upi" className="text-2xl font-bold tracking-tight">{t("upiTitle")}</h2>
            <p className="mt-3 text-muted-foreground">{t("upiBody")}</p>
            <ul className="mt-4 list-disc space-y-2 ps-5">
              {(["upi1", "upi2", "upi3", "upi4"] as const).map((k) => (
                <li key={k}>{t(k)}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq" className="mx-auto max-w-3xl px-4 py-16">
        <h2 id="faq" className="text-center text-3xl font-bold tracking-tight">{t("faqTitle")}</h2>
        <div className="mt-8 divide-y rounded-xl border bg-card">
          {faqs.map(({ q, a }) => (
            <details key={q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-4">
                  {q}
                  <span aria-hidden="true" className="text-xl text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-3 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Open source */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="flex flex-col items-center gap-4 rounded-xl bg-primary-soft px-6 py-12 text-center">
          <GitFork aria-hidden="true" className="size-8" />
          <h2 className="text-2xl font-bold tracking-tight">{t("openSourceTitle")}</h2>
          <p className="max-w-xl text-pretty">{t("openSourceBody")}</p>
          <a href={githubUrl()} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>
            {t("openSourceCta")}
          </a>
        </div>
      </section>
    </>
  );
}
