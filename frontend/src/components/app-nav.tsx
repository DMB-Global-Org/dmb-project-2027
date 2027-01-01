"use client";

import {
  BookUserIcon,
  Building2Icon,
  ContactIcon,
  FileCheckIcon,
  IdCardIcon,
  MailIcon,
  MailsIcon,
  NetworkIcon,
  SendIcon,
  Share2Icon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  UploadIcon,
  UserIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavKey =
  | "accounts"
  | "contacts"
  | "invitations"
  | "import"
  | "mailing"
  | "contactSettings"
  | "messages"
  | "profileData"
  | "socialmedia"
  | "consents"
  | "upline"
  | "security";

const ICONS: Record<NavKey, LucideIcon> = {
  accounts: NetworkIcon,
  contacts: ContactIcon,
  invitations: SendIcon,
  import: UploadIcon,
  mailing: MailIcon,
  contactSettings: SlidersHorizontalIcon,
  messages: MailsIcon,
  profileData: IdCardIcon,
  socialmedia: Share2Icon,
  consents: FileCheckIcon,
  upline: UsersIcon,
  security: ShieldCheckIcon,
};

/** Where an entry leads, when it is not the path of its own name. */
const HREFS: Partial<Record<NavKey, string>> = {
  contactSettings: "/contact-settings",
  profileData: "/profile",
  socialmedia: "/profile/socialmedia",
  consents: "/profile/consents",
  upline: "/profile/upline",
  security: "/profile/security",
};

/** Groups of the menu: a label with its entries as sub-items; empty groups are hidden. */
const GROUPS: readonly {
  id: string;
  label: "organization" | "contactsAndCustomers" | "actions" | "profile";
  icon: LucideIcon;
  keys: readonly NavKey[];
}[] = [
  {
    id: "organization",
    label: "organization",
    icon: Building2Icon,
    keys: ["accounts", "invitations", "import"],
  },
  {
    id: "contacts",
    label: "contactsAndCustomers",
    icon: BookUserIcon,
    keys: ["contacts", "contactSettings"],
  },
  { id: "actions", label: "actions", icon: ZapIcon, keys: ["mailing", "messages"] },
  {
    id: "profile",
    label: "profile",
    icon: UserIcon,
    keys: ["profileData", "socialmedia", "consents", "upline", "security"],
  },
];

const LINK_CLASS =
  "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-gold-text";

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
  const renderLink = (key: NavKey) => {
    const href = HREFS[key] ?? `/${key}`;
    // "My data" is the root of the profile pages, so only itself counts.
    const current =
      pathname === href || (key !== "profileData" && pathname.startsWith(`${href}/`));
    const Icon = ICONS[key];
    return (
      <Link
        key={key}
        href={href}
        onClick={onNavigate}
        aria-current={current ? "page" : undefined}
        className={LINK_CLASS}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        {t(key)}
      </Link>
    );
  };
  return (
    <nav className="flex flex-col gap-1">
      {GROUPS.map(({ id, label, icon: GroupIcon, keys }) => {
        const visible = items.filter((key) => keys.includes(key));
        if (visible.length === 0) return null;
        return (
          <div
            key={id}
            role="group"
            aria-labelledby={`nav-${id}`}
            className="flex flex-col gap-1"
          >
            <div
              id={`nav-${id}`}
              className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-sidebar-foreground"
            >
              <GroupIcon className="size-4 shrink-0" aria-hidden />
              {t(label)}
            </div>
            <div className="ml-5 flex flex-col gap-1 border-l border-sidebar-border pl-2">
              {visible.map(renderLink)}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
