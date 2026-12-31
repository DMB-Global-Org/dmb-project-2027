"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SOCIAL_NAMES, SOCIAL_PLATFORMS, type SocialLinks } from "@/lib/social";

/** An address field per platform, each with a button that opens the saved one. */
export function SocialFields({
  value,
  errors,
  disabled = false,
}: {
  value: SocialLinks;
  errors: Record<string, string>;
  disabled?: boolean;
}) {
  const t = useTranslations("social");

  return SOCIAL_PLATFORMS.map((platform) => {
    const saved = value[platform];
    const label = t("open", { name: SOCIAL_NAMES[platform] });
    return (
      <FormField
        key={platform}
        id={`social.${platform}`}
        label={SOCIAL_NAMES[platform]}
        error={errors[platform]}
      >
        <div className="flex items-center gap-2">
          <Input
            // A saved address comes back completed (https added).
            key={saved ?? ""}
            id={`social.${platform}`}
            name={`social.${platform}`}
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            maxLength={300}
            defaultValue={saved ?? ""}
            disabled={disabled}
            aria-invalid={errors[platform] ? true : undefined}
          />
          {saved ? (
            <Button
              variant="outline"
              size="icon"
              nativeButton={false}
              render={<a href={saved} target="_blank" rel="noopener noreferrer" />}
              aria-label={label}
              title={label}
            >
              <ExternalLinkIcon />
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled
              aria-label={label}
              title={label}
            >
              <ExternalLinkIcon />
            </Button>
          )}
        </div>
      </FormField>
    );
  });
}
