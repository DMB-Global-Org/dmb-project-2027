import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { UplinePersonValue } from "../../accounts/[id]/upline-person-value";
import { loadProfile } from "../load-profile";

export default async function UplinePage() {
  const [profile, t, tn] = await Promise.all([
    loadProfile(),
    getTranslations("profile"),
    getTranslations("nav"),
  ]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{tn("upline")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>{t("recommender")}</Label>
            <div className="text-sm">
              {profile.recommender ? <UplinePersonValue person={profile.recommender} /> : "–"}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>{t("directPlatinum")}</Label>
            <div className="text-sm">
              {profile.platinum ? (
                profile.platinum.id === profile.recommender?.id ? (
                  <span className="text-muted-foreground">{t("sameAsRecommender")}</span>
                ) : (
                  <UplinePersonValue person={profile.platinum} />
                )
              ) : (
                "–"
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
