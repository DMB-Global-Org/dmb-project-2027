"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { gql } from "@/lib/graphql/client";
import { IMPORT_PREVIEW_QUERY, IMPORT_RUN_MUTATION } from "@/lib/graphql/operations";
import type { StructureImport, StructureImportRow } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

interface Anchor {
  id: string;
  depth: number;
  label: string;
}

const personName = (row: Pick<StructureImportRow, "firstName" | "lastName" | "email">) =>
  [row.firstName, row.lastName].filter(Boolean).join(" ") || row.email || "–";

export function ImportView({
  anchors,
  names,
  defaultAnchor,
}: {
  anchors: Anchor[];
  /** Names of the accounts the caller sees, by id. */
  names: Record<string, string>;
  defaultAnchor: string;
}) {
  const t = useTranslations("import");
  const errorText = useApiErrorText();
  const router = useRouter();

  const [csv, setCsv] = useState<string | null>(null);
  const [anchorId, setAnchorId] = useState(defaultAnchor);
  const [plan, setPlan] = useState<StructureImport | null>(null);
  // What the last import did: the people it skipped stay on screen (decision 100).
  const [report, setReport] = useState<StructureImport | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    setPlan(null);
    setReport(null);
    setError(null);
    const file = event.target.files?.[0];
    setCsv(file ? await file.text() : null);
  }

  async function preview() {
    if (!csv) return;
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const data = await gql<{ previewStructureImport: StructureImport }>(
        IMPORT_PREVIEW_QUERY,
        { csv, anchorId },
      );
      setPlan(data.previewStructureImport);
    } catch (e) {
      setPlan(null);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    if (!csv) return;
    setBusy(true);
    try {
      const data = await gql<{ runStructureImport: StructureImport }>(IMPORT_RUN_MUTATION, {
        csv,
        anchorId,
      });
      toast.success(t("done", { count: data.runStructureImport.created }));
      setReport(data.runStructureImport);
      setPlan(null);
      setCsv(null);
      document.querySelector<HTMLInputElement>("#import-file")!.value = "";
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setConfirm(false);
      setBusy(false);
    }
  }

  // Why people were skipped, with how many: "reason" -> count.
  const reasons = Object.entries(
    (report?.rows ?? []).reduce<Record<string, number>>((counts, row) => {
      if (row.skip) counts[row.skip] = (counts[row.skip] ?? 0) + 1;
      return counts;
    }, {}),
  );

  // Names of the people created from the same file, for "goes under".
  const fileNames = Object.fromEntries(
    (plan?.rows ?? [])
      .filter((row) => !row.skip && !row.waiting && row.partnerNumber)
      .map((row) => [row.partnerNumber!, personName(row)]),
  );

  function placement(row: StructureImportRow): string {
    if (row.skip) return t(`skip.${row.skip}`);
    if (row.waiting) return t("waitingRow", { reason: t(`waiting.reason.${row.waiting}`) });
    if (row.placement === "FILE") {
      return t("under", { name: fileNames[row.recommenderNumber ?? ""] ?? row.recommenderNumber ?? "" });
    }
    const name = names[row.recommenderId ?? ""] ?? "";
    return row.placement === "ANCHOR" ? t("underAnchor", { name }) : t("under", { name });
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("fileTitle")}</CardTitle>
          <CardDescription>{t("fileHint")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="import-file" label={t("file")}>
              <Input id="import-file" type="file" accept=".csv,text/csv" onChange={pickFile} />
            </FormField>
            <FormField id="anchor" label={t("anchor")} hint={t("anchorHint")}>
              <NativeSelect
                id="anchor"
                value={anchorId}
                onChange={(e) => {
                  setAnchorId(e.target.value);
                  setPlan(null);
                }}
              >
                {anchors.map((anchor) => (
                  <option key={anchor.id} value={anchor.id}>
                    {`${"  ".repeat(anchor.depth)}${anchor.label}`}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <p className="text-xs text-muted-foreground">{t("privacy")}</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!csv || !anchorId || busy} onClick={preview}>
              {t("preview")}
            </Button>
            {plan && (
              <Button disabled={plan.created + plan.waiting === 0 || busy} onClick={() => setConfirm(true)}>
                {t("run", { count: plan.created + plan.waiting })}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {report && (
        <Card>
          <CardHeader>
            <CardTitle>{t("reportTitle")}</CardTitle>
            <CardDescription>
              {t("reportSummary", {
                created: report.created,
                waiting: report.waiting,
                skipped: report.skipped,
              })}
            </CardDescription>
          </CardHeader>
          {reasons.length > 0 && (
            <CardContent className="flex flex-col gap-3">
              <ul className="text-sm">
                {reasons.map(([reason, count]) => (
                  <li key={reason}>{`${t(`skip.${reason}`)}: ${count}`}</li>
                ))}
              </ul>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("line")}</TableHead>
                      <TableHead>{t("person")}</TableHead>
                      <TableHead>{t("number")}</TableHead>
                      <TableHead>{t("country")}</TableHead>
                      <TableHead>{t("result")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.rows
                      .filter((row) => row.skip)
                      .map((row) => (
                        <TableRow key={row.line} className="text-muted-foreground">
                          <TableCell className="tabular-nums">{row.line}</TableCell>
                          <TableCell>
                            <div className="font-medium">{personName(row)}</div>
                            {row.email && <div className="text-xs">{row.email}</div>}
                          </TableCell>
                          <TableCell className="tabular-nums">{row.partnerNumber ?? "–"}</TableCell>
                          <TableCell>{row.countryName || "–"}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{placement(row)}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {plan && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {t("summary", {
              created: plan.created,
              waiting: plan.waiting,
              skipped: plan.skipped,
            })}
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("line")}</TableHead>
                  <TableHead>{t("person")}</TableHead>
                  <TableHead>{t("number")}</TableHead>
                  <TableHead>{t("country")}</TableHead>
                  <TableHead>{t("result")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plan.rows.map((row) => (
                  <TableRow key={row.line} className={row.skip ? "text-muted-foreground" : undefined}>
                    <TableCell className="tabular-nums">{row.line}</TableCell>
                    <TableCell>
                      <div className="font-medium">{personName(row)}</div>
                      {row.email && <div className="text-xs">{row.email}</div>}
                    </TableCell>
                    <TableCell className="tabular-nums">{row.partnerNumber ?? "–"}</TableCell>
                    <TableCell>{row.countryName || "–"}</TableCell>
                    <TableCell>
                      {row.skip || row.waiting ? (
                        <Badge variant="outline">{placement(row)}</Badge>
                      ) : (
                        placement(row)
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <Dialog open={confirm} onOpenChange={(open) => !open && setConfirm(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("confirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("confirmText", { count: plan?.created ?? 0 })}
              {(plan?.waiting ?? 0) > 0 && ` ${t("confirmWaiting", { count: plan?.waiting ?? 0 })}`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              {t("cancel")}
            </Button>
            <Button disabled={busy} onClick={run}>
              {t("confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
