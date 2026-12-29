"use client";

import { Dialog } from "@base-ui/react/dialog";
import { MenuIcon, PanelLeftCloseIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { AppNav, type NavKey } from "@/components/app-nav";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LogoutButton } from "@/components/logout-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { rememberSidebarHidden } from "@/lib/sidebar";

/** From this width the panel stands beside the content; below it opens over it. */
const DESKTOP_QUERY = "(min-width: 64rem)";

/** The panel has its own colours in each theme; the shared controls take them. */
const PANEL_CLASS =
  "flex w-60 flex-col gap-6 overflow-y-auto bg-sidebar p-3 text-sidebar-foreground [--foreground:var(--sidebar-foreground)] [--muted-foreground:color-mix(in_srgb,var(--sidebar-foreground)_70%,transparent)] [--muted:var(--sidebar-accent)] [--primary:var(--sidebar-primary)] [--primary-foreground:var(--sidebar-primary-foreground)]";

/**
 * Layout of the signed-in application: the menu in a panel on the left. On a
 * desktop the panel shares the layer with the content and can be hidden (the
 * choice is kept in a cookie, so the server renders it right). On a tablet it
 * slides over the content and closes after a choice.
 */
export function AppShell({
  items,
  user,
  version,
  initiallyHidden,
  children,
}: {
  items: readonly NavKey[];
  user: string;
  version: ReactNode;
  initiallyHidden: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("nav");
  const [hidden, setHidden] = useState(initiallyHidden);
  const [overlayOpen, setOverlayOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const closeOverlay = () => {
      if (desktop.matches) setOverlayOpen(false);
    };
    desktop.addEventListener("change", closeOverlay);
    return () => desktop.removeEventListener("change", closeOverlay);
  }, []);

  function setDesktopHidden(value: boolean) {
    setHidden(value);
    rememberSidebarHidden(value);
  }

  const panel = (close: () => void, onNavigate?: () => void) => (
    <>
      <div className="flex items-start justify-between gap-2 px-3 pt-1">
        <div>
          <Link
            href="/"
            onClick={onNavigate}
            className="font-semibold tracking-wide text-gold-text"
          >
            dMb Global
          </Link>
          {version}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("hideMenu")}
          title={t("hideMenu")}
          onClick={close}
          className="-mr-2"
        >
          <PanelLeftCloseIcon />
        </Button>
      </div>
      <AppNav items={items} onNavigate={onNavigate} />
      <div className="mt-auto flex flex-col gap-3 border-t border-sidebar-border px-1 pt-3 text-xs">
        <span className="break-words px-2">{user}</span>
        <div className="flex items-center justify-between">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
        <div>
          <LogoutButton />
        </div>
      </div>
    </>
  );

  const closeOverlay = () => setOverlayOpen(false);
  const openLabel = t("showMenu");

  return (
    <div className="flex min-h-0 flex-1">
      {!hidden && (
        <aside
          className={`${PANEL_CLASS} sticky top-0 hidden h-dvh shrink-0 self-start lg:flex`}
        >
          {panel(() => setDesktopHidden(true))}
        </aside>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          className={`flex px-2 pt-2 ${hidden ? "" : "lg:hidden"}`}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label={openLabel}
            title={openLabel}
            aria-expanded={overlayOpen}
            onClick={() => setOverlayOpen(true)}
            className="lg:hidden"
          >
            <MenuIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={openLabel}
            title={openLabel}
            onClick={() => setDesktopHidden(false)}
            className="hidden lg:inline-flex"
          >
            <MenuIcon />
          </Button>
        </div>
        <main
          className={`w-full flex-1 px-4 pb-8 lg:px-6 ${hidden ? "pt-2" : "pt-2 lg:pt-6"}`}
        >
          {children}
        </main>
      </div>
      <Dialog.Root open={overlayOpen} onOpenChange={setOverlayOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <Dialog.Popup
            className={`${PANEL_CLASS} fixed inset-y-0 left-0 z-50 shadow-xl outline-none duration-200 data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left`}
          >
            <Dialog.Title className="sr-only">{t("menu")}</Dialog.Title>
            {panel(closeOverlay, closeOverlay)}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
