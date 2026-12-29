import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivationNotice } from "./activation-notice";
import { loadProfile } from "./load-profile";
import { ProfileForm } from "./profile-form";

/** "My data" (decision 129). */
export default async function ProfilePage() {
  const [profile, tn] = await Promise.all([loadProfile(), getTranslations("nav")]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <ActivationNotice profile={profile} other="consents" />
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{tn("profileData")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} />
        </CardContent>
      </Card>
    </div>
  );
}
