import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { MyProfile } from "@/lib/graphql/types";

/**
 * For an account awaiting activation. Completing the profile takes both pages
 * (data and consents), so it links to the other one.
 */
export async function ActivationNotice({
  profile,
  other,
}: {
  profile: MyProfile;
  other: "data" | "consents";
}) {
  if (profile.state !== "PENDING_ACTIVATION") return null;
  const t = await getTranslations("profile");
  return (
    <p className="rounded-lg border border-gold bg-accent p-3 text-sm text-accent-foreground">
      {profile.profileCompletedAt ? t("waitingActivation") : t("fillIn")}
      {!profile.profileCompletedAt && (
        <>
          {" "}
          <Link href={other === "data" ? "/profile" : "/profile/consents"} className="underline underline-offset-4">
            {other === "data" ? t("goToData") : t("goToConsents")}
          </Link>
        </>
      )}
    </p>
  );
}
