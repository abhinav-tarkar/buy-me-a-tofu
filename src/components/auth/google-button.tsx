import { getTranslations } from "next-intl/server";
import { googleSignInAction } from "@/app/(auth)/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { googleAuthEnabled } from "@/lib/env";

export async function GoogleButton({ next = "/dashboard" }: { next?: string }) {
  if (!googleAuthEnabled()) return null;
  const t = await getTranslations("auth");
  return (
    <>
      <form action={googleSignInAction}>
        <input type="hidden" name="next" value={next} />
        <SubmitButton variant="outline" className="w-full" size="lg">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          {t("google")}
        </SubmitButton>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs uppercase text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("or")}
        <span className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}
