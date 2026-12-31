"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { SocialFields } from "@/components/social-fields";
import { Button } from "@/components/ui/button";
import { gql } from "@/lib/graphql/client";
import { UPDATE_PROFILE_MUTATION } from "@/lib/graphql/operations";
import type { MyProfile } from "@/lib/graphql/types";
import { socialInput } from "@/lib/social";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

export function SocialForm({ profile }: { profile: MyProfile }) {
  const t = useTranslations("profile");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  // As the rest of the profile, waiting for the activation (decision 117).
  const locked = profile.state === "PENDING_ACTIVATION" && Boolean(profile.profileCompletedAt);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const socialLinks = socialInput(new FormData(event.currentTarget));
    setBusy(true);
    setErrors({});
    try {
      await gql(UPDATE_PROFILE_MUTATION, { input: { socialLinks } });
      toast.success(t("saved"));
      router.refresh();
    } catch (e) {
      setErrors({ [errorField(e) ?? "form"]: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <SocialFields value={profile.socialLinks} errors={errors} disabled={locked} />
      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      {locked ? (
        <p className="text-sm text-muted-foreground">{t("lockedNotice")}</p>
      ) : (
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
      )}
    </form>
  );
}
