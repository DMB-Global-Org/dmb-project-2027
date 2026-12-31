/** Profiles a Partner or a contact may link to (decision 159). */
export const SOCIAL_PLATFORMS = ["tiktok", "x", "instagram", "facebook", "linkedin"] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type SocialLinks = Partial<Record<SocialPlatform, string | null>>;

/** Brand names, the same in every language. */
export const SOCIAL_NAMES: Record<SocialPlatform, string> = {
  tiktok: "TikTok",
  x: "X",
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
};

/** What the form holds, as the API takes it. */
export const socialInput = (form: FormData) =>
  Object.fromEntries(
    SOCIAL_PLATFORMS.map((p) => [p, String(form.get(`social.${p}`) ?? "").trim()]),
  );
