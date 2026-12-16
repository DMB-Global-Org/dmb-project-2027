"use client";

import {
  MailIcon,
  NetworkIcon,
  SendIcon,
  UploadIcon,
  UserIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavKey = "accounts" | "invitations" | "import" | "mailing" | "profile";

const ICONS: Record<NavKey, LucideIcon> = {
  accounts: NetworkIcon,
  invitations: SendIcon,
  import: UploadIcon,
  mailing: MailIcon,
  profile: UserIcon,
};

/** Menu of the signed-in application; which entries appear is decided by the layout. */
export function AppNav({
  items,
  onNavigate,
}: {
  items: readonly NavKey[];
  onNavigate?: () => void;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((key) => {
        const href = `/${key}`;
        const current = pathname === href || pathname.startsWith(`${href}/`);
        const Icon = ICONS[key];
        return (
          <Link
            key={key}
            href={href}
            onClick={onNavigate}
            aria-current={current ? "page" : undefined}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-gold"
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
