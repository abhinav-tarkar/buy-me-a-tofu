import { getTranslations } from "next-intl/server";
import { requireCreator } from "@/lib/auth";
import { ProfileForm } from "./profile-form";

export default async function EditProfilePage() {
  const user = await requireCreator();
  const t = await getTranslations("dashboard.profileForm");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <div className="rounded-xl border bg-card p-5 sm:p-6">
        <ProfileForm profile={user.profile} />
      </div>
    </div>
  );
}
