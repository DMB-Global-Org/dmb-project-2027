import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UplinePersonValue } from "../../accounts/[id]/upline-person-value";
import { loadProfile } from "../load-profile";

/** A heading with the person's details set apart on a panel of their own. */
function Person({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium">{title}</h3>
      <div className="rounded-lg border bg-muted/50 p-3 text-sm">{children}</div>
    </section>
  );
}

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
        <CardContent className="flex flex-col gap-5">
          <Person title={t("recommender")}>
            {profile.recommender ? <UplinePersonValue person={profile.recommender} /> : "–"}
          </Person>
          <Person title={t("directPlatinum")}>
            {profile.platinum ? (
              profile.platinum.id === profile.recommender?.id ? (
                <span className="text-muted-foreground">{t("sameAsRecommender")}</span>
              ) : (
                <UplinePersonValue person={profile.platinum} />
              )
            ) : (
              "–"
            )}
          </Person>
        </CardContent>
      </Card>
    </div>
  );
}
