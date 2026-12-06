import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Menu } from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

export async function SiteHeader() {
  const [t, user] = await Promise.all([getTranslations("nav"), getSessionUser()]);
  const isAdmin = user?.profile?.role === "admin";

  const authLinks = user ? (
    <>
      <Link href="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        {t("dashboard")}
      </Link>
      {isAdmin ? (
        <Link href="/admin" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          {t("admin")}
        </Link>
      ) : null}
      <form action="/auth/signout" method="post">
        <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
          {t("logout")}
        </button>
      </form>
    </>
  ) : (
    <>
      <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        {t("login")}
      </Link>
      <Link href="/signup" className={buttonVariants({ size: "sm" })}>
        {t("signup")}
      </Link>
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        {t("skipToContent")}
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="shrink-0 rounded-lg" aria-label="Buy Me a Tofu — home">
          <Logo />
        </Link>

        <nav aria-label={t("mainNav")} className="hidden items-center gap-1 md:flex">
          <Link href="/explore" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            {t("explore")}
          </Link>
          {authLinks}
          <LanguageSwitcher className="ms-2" />
          <ThemeToggle />
        </nav>

        {/* Mobile: native disclosure, works without JavaScript */}
        <details className="group relative md:hidden">
          <summary
            className={cn(buttonVariants({ variant: "outline", size: "icon" }), "list-none [&::-webkit-details-marker]:hidden")}
            aria-label={t("menu")}
          >
            <Menu aria-hidden="true" />
          </summary>
          <div className="absolute end-0 mt-2 flex w-64 flex-col gap-2 rounded-xl border bg-card p-3 shadow-lg">
            <Link href="/explore" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              {t("explore")}
            </Link>
            {authLinks}
            <div className="flex items-center justify-between gap-2 border-t pt-3">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
