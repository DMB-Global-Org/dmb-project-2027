import type { MetadataRoute } from "next";
import { getTranslations } from "next-intl/server";

/** Lets a phone put dMb on its home screen. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [t, tc] = await Promise.all([getTranslations("app"), getTranslations("contacts")]);
  return {
    name: t("name"),
    short_name: "dMb",
    start_url: "/",
    display: "standalone",
    background_color: "#0a1633",
    theme_color: "#0a1633",
    icons: [192, 512].map((size) => ({
      src: `/icons/${size}`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
    // Offered on a long press of the icon where the system supports it.
    shortcuts: [{ name: tc("addPerson"), url: "/contacts/add" }],
  };
}
