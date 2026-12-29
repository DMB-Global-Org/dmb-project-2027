import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MY_PROFILE_QUERY, SECOND_FACTOR_SETTINGS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { MyProfile, SecondFactorSettings } from "@/lib/graphql/types";
import { requireViewer } from "@/lib/graphql/viewer";
import { ProfileForm } from "./profile-form";
import { SecurityCard } from "./security-card";

export default async function ProfilePage() {
  const viewer = await requireViewer();
  const [t, tev] = await Promise.all([getTranslations("profile"), getTranslations("emailVerification")]);
  const [{ myProfile }, { secondFactorSettings }] = await Promise.all([
    serverGql<{ myProfile: MyProfile | null }>(MY_PROFILE_QUERY),
    serverGql<{ secondFactorSettings: SecondFactorSettings }>(SECOND_FACTOR_SETTINGS_QUERY),
  ]);

  // A SuperAdministrator has no Partner profile.
  if (!myProfile) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <p className="text-muted-foreground">{t("none", { email: viewer.email })}</p>
        <SecurityCard settings={secondFactorSettings} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      {myProfile.state === "PENDING_ACTIVATION" && (
        <p className="rounded-lg border border-gold bg-accent p-3 text-sm text-accent-foreground">
          {myProfile.profileCompletedAt ? t("waitingActivation") : t("fillIn")}
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("title")}</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <span className="break-all">{myProfile.email}</span>
            <Badge variant={myProfile.emailVerified ? "success" : "outline"}>
              {myProfile.emailVerified ? tev("verified") : tev("unverified")}
            </Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={myProfile} />
        </CardContent>
      </Card>
      <SecurityCard settings={secondFactorSettings} />
    </div>
  );
}
