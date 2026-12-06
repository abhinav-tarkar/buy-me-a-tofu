import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { contactEmail } from "@/lib/env";
import { getSessionUser } from "@/lib/auth";

export default async function SuspendedPage() {
  const [t, user] = await Promise.all([getTranslations("auth"), getSessionUser()]);
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <h1 className="text-2xl font-bold">{t("suspendedTitle")}</h1>
      <Alert tone="warning" className="mt-4">
        <p>{t("suspendedBody")}</p>
        {user?.profile?.suspended_reason ? <p className="mt-2 font-medium">{user.profile.suspended_reason}</p> : null}
      </Alert>
      <p className="mt-4 text-sm">
        <a className="text-primary underline" href={`mailto:${contactEmail()}`}>{contactEmail()}</a>
      </p>
    </div>
  );
}
