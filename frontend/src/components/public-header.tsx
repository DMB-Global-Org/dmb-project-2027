import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { VersionLabel } from "@/components/version-label";

/** Top bar of the pages before login: brand, language and theme. */
export function PublicHeader() {
  return (
    <header className="bg-sidebar text-sidebar-foreground [--muted-foreground:color-mix(in_srgb,var(--sidebar-foreground)_70%,transparent)] [--primary:var(--sidebar-primary)] [--primary-foreground:var(--sidebar-primary-foreground)]">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3">
        <div>
          <span className="font-semibold tracking-wide text-gold-text">dMb Global</span>
          <VersionLabel />
        </div>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
