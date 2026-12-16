"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { gql } from "@/lib/graphql/client";
import {
  DISCARD_WAITING_MUTATION,
  INVITE_WAITING_MUTATION,
  SET_WAITING_EMAIL_MUTATION,
} from "@/lib/graphql/operations";
import type { ImportWaitingEntry } from "@/lib/graphql/types";
import { searchMatcher } from "@/lib/search";
import { useApiErrorText } from "@/lib/use-api-error";
import { CollapsibleCard } from "./collapsible-card";
import { SearchField } from "./search-field";

const personName = (entry: ImportWaitingEntry) =>
  [entry.firstName, entry.lastName].filter(Boolean).join(" ") || "–";

/**
 * People of earlier imports whose e-mail could not be used (decision 101). The
 * caller creates a registration link for each one (shown once) or removes them.
 */
export function WaitingList({ entries }: { entries: ImportWaitingEntry[] }) {
  const t = useTranslations("import.waiting");
  const ta = useTranslations("accounts");
  const [query, setQuery] = useState("");
  const matches = searchMatcher(query);
  const visible = matches
    ? entries.filter((e) => matches([e.lastName, e.firstName, e.partnerCountry, e.partnerNumber]))
    : entries;
  const format = useFormatter();
  const errorText = useApiErrorText();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [discarding, setDiscarding] = useState<ImportWaitingEntry | null>(null);
  const [emailFor, setEmailFor] = useState<ImportWaitingEntry | null>(null);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");

  function openEmail(entry: ImportWaitingEntry) {
    setEmail("");
    setEmailError("");
    setEmailFor(entry);
  }

  async function saveEmail(event: FormEvent) {
    event.preventDefault();
    if (!emailFor) return;
    setBusy(true);
    setEmailError("");
    try {
      await gql(SET_WAITING_EMAIL_MUTATION, { id: emailFor.id, email });
      toast.success(t("emailSaved"));
      setEmailFor(null);
      router.refresh();
    } catch (e) {
      setEmailError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function invite(id: string) {
    setBusy(true);
    try {
      const data = await gql<{ inviteWaiting: { url: string; expiresAt: string } }>(
        INVITE_WAITING_MUTATION,
        { id },
      );
      setLink(data.inviteWaiting);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    if (!discarding) return;
    setBusy(true);
    try {
      await gql(DISCARD_WAITING_MUTATION, { id: discarding.id });
      toast.success(t("discarded"));
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setDiscarding(null);
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  return (
    <>
      <CollapsibleCard
        title={t("title")}
        count={entries.length}
        description={t("hint")}
        contentClassName="flex flex-col gap-4"
      >
        {entries.length > 0 && (
          <SearchField value={query} onChange={setQuery} placeholder={t("searchPlaceholder")} />
        )}
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">{ta("searchEmpty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("person")}</TableHead>
                    <TableHead>{t("number")}</TableHead>
                    <TableHead>{t("reasonTitle")}</TableHead>
                    <TableHead>{t("added")}</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <div className="font-medium">{personName(entry)}</div>
                        {entry.phone && <div className="text-xs">{entry.phone}</div>}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {`${entry.partnerCountry} ${entry.partnerNumber}`}
                      </TableCell>
                      <TableCell>{t(`reason.${entry.reason}`)}</TableCell>
                      <TableCell>
                        {format.dateTime(new Date(entry.createdAt), { dateStyle: "medium" })}
                      </TableCell>
                      <TableCell className="flex justify-end gap-2">
                        <Button size="sm" disabled={busy} onClick={() => invite(entry.id)}>
                          {t("invite")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => openEmail(entry)}
                        >
                          {t("enterEmail")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => setDiscarding(entry)}
                        >
                          {t("discard")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
      </CollapsibleCard>

      <Dialog open={link !== null} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("linkTitle")}</DialogTitle>
            <DialogDescription>
              {link &&
                t("linkText", {
                  until: format.dateTime(new Date(link.expiresAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                })}
            </DialogDescription>
          </DialogHeader>
          {link && <Input readOnly value={link.url} onFocus={(e) => e.target.select()} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLink(null)}>
              {t("close")}
            </Button>
            <Button onClick={() => link && copy(link.url)}>{t("copy")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={emailFor !== null} onOpenChange={(open) => !open && setEmailFor(null)}>
        <DialogContent>
          <form onSubmit={saveEmail} className="contents" noValidate>
            <DialogHeader>
              <DialogTitle>
                {emailFor && t("emailTitle", { name: personName(emailFor) })}
              </DialogTitle>
              <DialogDescription>{t("emailText")}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label={t("emailLabel")}
                aria-invalid={emailError ? true : undefined}
                placeholder={t("emailLabel")}
                autoComplete="off"
                autoFocus
              />
              {emailError && (
                <p role="alert" className="text-xs text-destructive">
                  {emailError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEmailFor(null)}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={busy || email.trim() === ""}>
                {t("emailSave")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={discarding !== null} onOpenChange={(open) => !open && setDiscarding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("discardTitle")}</DialogTitle>
            <DialogDescription>{t("discardText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscarding(null)}>
              {t("cancel")}
            </Button>
            <Button disabled={busy} onClick={discard}>
              {t("discard")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
