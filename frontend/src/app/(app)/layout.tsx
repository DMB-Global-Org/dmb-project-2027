import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import type { NavKey } from "@/components/app-nav";
import { AppShell } from "@/components/app-shell";
import { VersionLabel } from "@/components/version-label";
import { canSendMailing } from "@/lib/graphql/types";
import { requireViewer } from "@/lib/graphql/viewer";
import { SIDEBAR_COOKIE, SIDEBAR_HIDDEN } from "@/lib/sidebar";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [viewer, tr, cookieStore] = await Promise.all([
    requireViewer(),
    getTranslations("roles"),
    cookies(),
  ]);
  const items: NavKey[] =
    viewer.state === "ACTIVE"
      ? [
          "accounts",
          "invitations",
          "import",
          ...(canSendMailing(viewer.role) ? (["mailing"] as const) : []),
          "profile",
        ]
      : ["profile"];

  return (
    <AppShell
      items={items}
      user={`${viewer.email} · ${tr(viewer.role)}`}
      version={<VersionLabel />}
      initiallyHidden={cookieStore.get(SIDEBAR_COOKIE)?.value === SIDEBAR_HIDDEN}
    >
      {children}
    </AppShell>
  );
}
