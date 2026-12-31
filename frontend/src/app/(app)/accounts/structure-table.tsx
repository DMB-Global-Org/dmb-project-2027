"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { searchMatcher } from "@/lib/search";
import { structureView } from "@/lib/structure-tree";
import {
  displayName,
  isPlatinumLevel,
  type AccountState,
  type PartnerStatus,
  type StructureEntry,
} from "@/lib/graphql/types";

const STATE_VARIANT: Record<
  AccountState,
  "success" | "secondary" | "destructive" | "outline"
> = {
  ACTIVE: "success",
  PENDING_ACTIVATION: "outline",
  DEACTIVATED: "destructive",
};

/** Statuses above plain "active" get a label next to the name. */
const HIGHLIGHTED_STATUSES: ReadonlySet<PartnerStatus> = new Set([
  "LEADER_CLUB",
  "GO_MAGIC",
  "DIAMOND_SCHOOL",
]);

/**
 * Levels deeper than the limit share the last indentation. On desktop the
 * viewer picks the limit (remembered in the browser) and until then it depends
 * on the screen: desktop or tablet. On mobile it is fixed.
 */
const MOBILE_INDENT_LEVELS = 6;
const DEFAULT_INDENT_LEVELS = 64;
const TABLET_INDENT_LEVELS = 32;
/** The same breakpoint from which the menu panel stands beside the content. */
const DESKTOP_QUERY = "(min-width: 64rem)";
const MIN_INDENT_LEVELS = 8;
const MAX_INDENT_LEVELS = 64;
const INDENT_LEVELS_STEP = 8;
const INDENT_STORAGE_KEY = "structure.maxIndentLevel";

const indentListeners = new Set<() => void>();
/** Keeps the choice for this visit when the browser refuses storage. */
let unsavedIndentLevels: number | null = null;

function subscribeToIndentLevels(listener: () => void) {
  indentListeners.add(listener);
  window.addEventListener("storage", listener);
  const desktop = window.matchMedia(DESKTOP_QUERY);
  desktop.addEventListener("change", listener);
  return () => {
    desktop.removeEventListener("change", listener);
    indentListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readIndentLevels(): number {
  if (unsavedIndentLevels !== null) return unsavedIndentLevels;
  try {
    const stored = Number(window.localStorage.getItem(INDENT_STORAGE_KEY));
    if (
      stored >= MIN_INDENT_LEVELS &&
      stored <= MAX_INDENT_LEVELS &&
      stored % INDENT_LEVELS_STEP === 0
    )
      return stored;
  } catch {
    // No access to storage: the default for the screen applies.
  }
  return window.matchMedia(DESKTOP_QUERY).matches
    ? DEFAULT_INDENT_LEVELS
    : TABLET_INDENT_LEVELS;
}

function saveIndentLevels(levels: number) {
  try {
    window.localStorage.setItem(INDENT_STORAGE_KEY, String(levels));
    unsavedIndentLevels = null;
  } catch {
    unsavedIndentLevels = levels;
  }
  indentListeners.forEach((listener) => listener());
}

const indentOf = (depth: number, limit: number) =>
  `${Math.min(depth, limit) * 1.25}rem`;

/**
 * Accounts matching the query (every word must occur in the joined fields) and
 * everybody above them, so that a match keeps its place in the tree.
 */
function searchStructure(
  structure: StructureEntry[],
  matches: NonNullable<ReturnType<typeof searchMatcher>>,
) {
  const matching = new Set<string>();
  const visible = new Set<string>();
  const path: StructureEntry[] = [];
  for (const entry of structure) {
    while (path.length > 0 && path[path.length - 1].depth >= entry.depth)
      path.pop();
    path.push(entry);
    const { lastName, firstName, email, partnerCountry, partnerNumber } =
      entry.account;
    if (matches([lastName, firstName, email, partnerCountry, partnerNumber])) {
      matching.add(entry.account.id);
      path.forEach(({ account }) => visible.add(account.id));
    }
  }
  return { matching, visible };
}

/** The person the view is focused on stays in the address: Back goes up. */
const FOCUS_PARAM = "focus";

function focusOn(id: string | null) {
  window.history.pushState(
    null,
    "",
    id === null
      ? window.location.pathname
      : `?${new URLSearchParams({ [FOCUS_PARAM]: id })}`,
  );
}

/**
 * The structure arrives as a flat list in tree order. It is shown one level at
 * a time (see `structureView`); only a search shows the tree in depth.
 */
export function StructureTable({ structure }: { structure: StructureEntry[] }) {
  const format = useFormatter();
  const t = useTranslations("accounts");
  const tr = useTranslations("roles");
  const ta = useTranslations("administrator");
  const ts = useTranslations("statuses");
  const tst = useTranslations("states");
  const [query, setQuery] = useState("");
  const matches = searchMatcher(query);
  const search = matches && searchStructure(structure, matches);
  const indentLevels = useSyncExternalStore(
    subscribeToIndentLevels,
    readIndentLevels,
    () => DEFAULT_INDENT_LEVELS,
  );
  const focusId = useSearchParams().get(FOCUS_PARAM);
  const view = structureView(structure, focusId);

  const rows = search
    ? structure
        .filter((entry) => search.visible.has(entry.account.id))
        .map((entry) => ({ entry, level: entry.depth, hasChildren: false }))
    : view.rows;
  const focused = view.path.at(-1);
  // How far below the own account the person on top stands.
  const topLevel = search ? 0 : Math.max(view.path.length - 1, 0);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex w-full items-center gap-2 text-sm text-muted-foreground md:w-auto">
          {t("search")}
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="min-w-0 flex-1 text-foreground md:w-80 md:flex-none"
          />
        </label>
        {/* Only search results go deep enough to need the limit. */}
        {search && (
          <label className="ml-auto hidden items-center gap-2 text-sm whitespace-nowrap text-muted-foreground md:flex">
            {t("indentLevels")}
            <input
              type="range"
              min={MIN_INDENT_LEVELS}
              max={MAX_INDENT_LEVELS}
              step={INDENT_LEVELS_STEP}
              value={indentLevels}
              onChange={(e) => saveIndentLevels(Number(e.target.value))}
              className="w-32 accent-gold"
            />
            <span className="w-6 text-right tabular-nums text-foreground" aria-hidden>
              {indentLevels}
            </span>
          </label>
        )}
      </div>
      {!search && view.path.length > 1 && (
        <nav
          aria-label={t("breadcrumbs")}
          className="rounded-lg border bg-muted/40 px-3 py-2 text-sm"
        >
          <ol className="flex flex-wrap items-center gap-1">
            {view.path.map(({ account }, index) => (
              <li key={account.id} className="flex min-w-0 items-center gap-1">
                {index > 0 && (
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                )}
                {account === focused?.account ? (
                  <span aria-current="page" className="font-medium">
                    {displayName(account)}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => focusOn(account.id)}
                    className="rounded text-muted-foreground hover:text-foreground hover:underline"
                  >
                    {displayName(account)}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div
        key={focused?.account.id}
        className="flex min-h-0 flex-col overflow-hidden rounded-lg border *:data-[slot=table-container]:min-h-0 *:data-[slot=table-container]:overflow-auto"
      >
        <Table>
          {/* The header row stays in place while the rows scroll under it. */}
          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)]">
            <TableRow>
              <TableHead>
                {t("person")}
                {!search && focused && (
                  <span className="ml-1 font-normal text-muted-foreground">
                    {/* The rows below the person on top are their front line. */}
                    {topLevel > 0
                      ? t("levelWidth", { level: topLevel, width: rows.length - 1 })
                      : t("width", { width: rows.length - 1 })}
                  </span>
                )}
              </TableHead>
              <TableHead className="w-px">{t("state")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {search && rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={2}
                  className="py-6 text-center text-muted-foreground"
                >
                  {t("searchEmpty")}
                </TableCell>
              </TableRow>
            )}
            {rows.map(({ entry: { account }, level, hasChildren }) => {
              const isOpen = account.id === focused?.account.id;
              const Chevron = isOpen ? ChevronDown : ChevronRight;
              return (
                <TableRow
                  // A detached Platinum is listed twice for a SuperAdministrator:
                  // as the marker they left and as the root of their own tree.
                  key={`${account.id}:${account.detachedOrg}`}
                  // The text of an account that is not active is dimmed.
                  className={[
                    account.state !== "ACTIVE" && "text-muted-foreground",
                    // Shown only to place a search result in the tree.
                    search && !search.matching.has(account.id) && "opacity-50",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {/* Takes all the width the state column leaves; long names are truncated. */}
                  <TableCell className="w-full max-w-0 min-w-[30rem]">
                    {/* Indentation shows who stands below whom, up to a limit. */}
                    <div
                      className="flex items-start gap-1 pl-(--indent-mobile) md:pl-(--indent-desktop)"
                      style={
                        {
                          "--indent-mobile": indentOf(level, MOBILE_INDENT_LEVELS),
                          "--indent-desktop": indentOf(level, indentLevels),
                        } as CSSProperties
                      }
                    >
                      {hasChildren ? (
                        <button
                          type="button"
                          // Closing the person on top goes one level up.
                          onClick={() =>
                            focusOn(
                              isOpen
                                ? (view.path.at(-2)?.account.id ?? null)
                                : account.id,
                            )
                          }
                          aria-expanded={isOpen}
                          aria-label={isOpen ? t("collapse") : t("expand")}
                          className="mt-0.5 size-5 shrink-0 rounded text-muted-foreground hover:bg-muted"
                        >
                          <Chevron className="size-4" aria-hidden />
                        </button>
                      ) : (
                        <span className="size-5 shrink-0" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/accounts/${account.id}`}
                            title={displayName(account)}
                            className="min-w-0 truncate font-medium hover:underline"
                          >
                            {level > Math.min(MOBILE_INDENT_LEVELS, indentLevels) && (
                              <span
                                className={`mr-1 text-xs font-normal tabular-nums text-muted-foreground${
                                  level > indentLevels ? "" : " md:hidden"
                                }`}
                                title={t("level", { level })}
                              >
                                ↳{level}
                              </span>
                            )}
                            {displayName(account)}
                          </Link>
                          {/* "General" is the default and the Platinum levels have an image badge. */}
                          {account.role !== "GENERAL" &&
                            !isPlatinumLevel(account.role) && (
                              <Badge variant="outline" className="shrink-0">
                                {tr(account.role)}
                              </Badge>
                            )}
                          {account.isAdministrator && (
                            <Badge variant="outline" className="shrink-0">
                              {ta("badge")}
                            </Badge>
                          )}
                          {HIGHLIGHTED_STATUSES.has(account.status) ? (
                            <Badge variant="secondary" className="shrink-0">
                              {ts(account.status)}
                            </Badge>
                          ) : (
                            /* Colour is not the only cue: screen readers get the status. */
                            <span className="sr-only">
                              {ts(account.status)}
                            </span>
                          )}
                        </div>
                        {account.detachedOrg && (
                          <div className="text-xs text-gold-text">
                            {t("detached", {
                              date: format.dateTime(
                                new Date(account.promotedAt ?? 0),
                                {
                                  dateStyle: "medium",
                                },
                              ),
                            })}
                          </div>
                        )}
                        {(account.firstName || account.lastName) && (
                          <div
                            className="truncate text-xs text-muted-foreground"
                            title={account.email}
                          >
                            {account.email}
                          </div>
                        )}
                        {account.partnerNumber && (
                          <div className="text-xs tabular-nums text-muted-foreground">
                            {`${account.partnerCountry ?? ""} ${account.partnerNumber}`.trim()}
                          </div>
                        )}
                      </div>
                      {/* The badge stands beside all the lines of the person. */}
                      {isPlatinumLevel(account.role) && (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <span className="-my-2 ml-1 shrink-0 self-center" />
                            }
                          >
                            <Image
                              src={`/badges/${account.role.toLowerCase()}.png`}
                              alt={tr(account.role)}
                              width={48}
                              height={48}
                              className="size-12 object-contain"
                            />
                          </TooltipTrigger>
                          <TooltipContent>{tr(account.role)}</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="w-px">
                    <div className="flex flex-col items-start gap-1">
                      <Badge variant={STATE_VARIANT[account.state]}>
                        {tst(account.state)}
                      </Badge>
                      <Badge
                        variant={
                          account.profileCompleted ? "secondary" : "outline"
                        }
                      >
                        {account.profileCompleted
                          ? t("profileDone")
                          : t("profileMissing")}
                      </Badge>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
