import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivationNotice } from "./activation-notice";
import { loadProfile } from "./load-profile";
import { ProfileForm } from "./profile-form";

/** "My data" (decision 129). */
export default async function ProfilePage() {
  const [profile, tn, tev] = await Promise.all([
    loadProfile(),
    getTranslations("nav"),
    getTranslations("emailVerification"),
  ]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <ActivationNotice profile={profile} other="consents" />
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{tn("profileData")}</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <span className="break-all">{profile.email}</span>
            <Badge variant={profile.emailVerified ? "success" : "outline"}>
              {profile.emailVerified ? tev("verified") : tev("unverified")}
            </Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} />
        </CardContent>
      </Card>
    </div>
  );
}
