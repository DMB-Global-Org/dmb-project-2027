import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import type { NavKey } from "@/components/app-nav";
import { AppShell } from "@/components/app-shell";
import { SecondFactorReminder } from "@/components/second-factor-reminder";
import { VersionLabel } from "@/components/version-label";
import { canSendMailing } from "@/lib/graphql/types";
import { requireViewer } from "@/lib/graphql/viewer";
import { SIDEBAR_COOKIE, SIDEBAR_HIDDEN } from "@/lib/sidebar";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [viewer, tr, ta, cookieStore] = await Promise.all([
    requireViewer(),
    getTranslations("roles"),
    getTranslations("administrator"),
    cookies(),
  ]);
  // A SuperAdministrator has no Partner profile: only the security page.
  const profile: NavKey[] = viewer.isSuperAdmin
    ? ["security"]
    : ["profileData", "socialmedia", "consents", "upline", "security"];
  const items: NavKey[] =
    viewer.state === "ACTIVE"
      ? [
          "accounts",
          "contacts",
          "invitations",
          "import",
          ...(canSendMailing(viewer) ? (["mailing"] as const) : []),
          ...(viewer.isSuperAdmin ? (["contactSettings", "messages"] as const) : []),
          ...profile,
        ]
      : profile;

  // SuperAdministrator is a system account without a qualification (decision 122).
  const viewerLabel = viewer.isSuperAdmin
    ? ta("superAdministrator")
    : [viewer.role ? tr(viewer.role) : null, viewer.isAdministrator ? ta("badge") : null]
        .filter(Boolean)
        .join(", ");

  return (
    <AppShell
      items={items}
      mayAddPerson={viewer.state === "ACTIVE" && !viewer.isSuperAdmin}
      user={`${viewer.email} · ${viewerLabel}`}
      version={<VersionLabel />}
      initiallyHidden={cookieStore.get(SIDEBAR_COOKIE)?.value === SIDEBAR_HIDDEN}
    >
      {children}
      {viewer.state === "ACTIVE" && !viewer.mfaEnabled && <SecondFactorReminder />}
    </AppShell>
  );
}
