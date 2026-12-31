"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

/**
 * The structure arrives as a flat list in tree order (a person is followed by
 * everybody below them), so a person has sub-levels when the next entry is
 * deeper, and collapsing hides the following entries that are deeper than it.
 */
export function StructureTable({ structure }: { structure: StructureEntry[] }) {
  const format = useFormatter();
  const t = useTranslations("accounts");
  const tr = useTranslations("roles");
  const ta = useTranslations("administrator");
  const ts = useTranslations("statuses");
  const tst = useTranslations("states");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const matches = searchMatcher(query);
  const search = matches && searchStructure(structure, matches);
  const indentLevels = useSyncExternalStore(
    subscribeToIndentLevels,
    readIndentLevels,
    () => DEFAULT_INDENT_LEVELS,
  );

  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const parentIds = structure.flatMap((entry, index) =>
    (structure[index + 1]?.depth ?? 0) > entry.depth ? [entry.account.id] : [],
  );

  const rows: { entry: StructureEntry; hasChildren: boolean }[] = [];
  let hiddenBelow: number | null = null;
  structure.forEach((entry, index) => {
    // A search shows its results whatever is collapsed.
    if (search) {
      if (search.visible.has(entry.account.id))
        rows.push({ entry, hasChildren: false });
      return;
    }
    if (hiddenBelow !== null) {
      if (entry.depth > hiddenBelow) return;
      hiddenBelow = null;
    }
    const hasChildren = (structure[index + 1]?.depth ?? 0) > entry.depth;
    rows.push({ entry, hasChildren });
    if (hasChildren && collapsed.has(entry.account.id))
      hiddenBelow = entry.depth;
  });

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
        {parentIds.length > 0 && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCollapsed(new Set())}
              disabled={search !== null || collapsed.size === 0}
            >
              {t("expandAll")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCollapsed(new Set(parentIds))}
              disabled={
                search !== null || parentIds.every((id) => collapsed.has(id))
              }
            >
              {t("collapseAll")}
            </Button>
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
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border *:data-[slot=table-container]:min-h-0 *:data-[slot=table-container]:overflow-auto">
        <Table>
          {/* The header row stays in place while the rows scroll under it. */}
          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)]">
            <TableRow>
              <TableHead>{t("person")}</TableHead>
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
            {rows.map(({ entry: { depth, account }, hasChildren }) => {
              const isCollapsed = collapsed.has(account.id);
              const Chevron = isCollapsed ? ChevronRight : ChevronDown;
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
                          "--indent-mobile": indentOf(depth, MOBILE_INDENT_LEVELS),
                          "--indent-desktop": indentOf(depth, indentLevels),
                        } as CSSProperties
                      }
                    >
                      {hasChildren ? (
                        <button
                          type="button"
                          onClick={() => toggle(account.id)}
                          aria-expanded={!isCollapsed}
                          aria-label={isCollapsed ? t("expand") : t("collapse")}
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
                            {depth > Math.min(MOBILE_INDENT_LEVELS, indentLevels) && (
                              <span
                                className={`mr-1 text-xs font-normal tabular-nums text-muted-foreground${
                                  depth > indentLevels ? "" : " md:hidden"
                                }`}
                                title={t("level", { level: depth })}
                              >
                                ↳{depth}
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
