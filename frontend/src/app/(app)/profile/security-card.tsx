"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { SecondFactorStep } from "@/components/second-factor-step";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import {
  DISABLE_SECOND_FACTOR_MUTATION,
  ENABLE_SECOND_FACTOR_MUTATION,
  FORGET_TRUSTED_DEVICES_MUTATION,
  REGENERATE_RECOVERY_CODES_MUTATION,
  START_ENABLE_SECOND_FACTOR_MUTATION,
  START_SECOND_FACTOR_CHANGE_MUTATION,
} from "@/lib/graphql/operations";
import type { SecondFactorChallenge, SecondFactorSettings } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

type Purpose = "enable" | "disable" | "codes";

/** Two-factor authentication of one's own account (decision 124). */
export function SecurityCard({ settings }: { settings: SecondFactorSettings }) {
  const t = useTranslations("security");
  const errorText = useApiErrorText();
  const router = useRouter();
  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [challenge, setChallenge] = useState<SecondFactorChallenge | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setPurpose(null);
    setChallenge(null);
    setError(null);
  }

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("securityPassword") ?? "");
    setBusy(true);
    setError(null);
    try {
      const data = await gql<Record<string, SecondFactorChallenge>>(
        purpose === "enable" ? START_ENABLE_SECOND_FACTOR_MUTATION : START_SECOND_FACTOR_CHANGE_MUTATION,
        { password },
      );
      setChallenge(Object.values(data)[0]!);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(code: string) {
    const variables = { token: challenge!.token, code };
    if (purpose === "disable") {
      await gql(DISABLE_SECOND_FACTOR_MUTATION, variables);
      toast.success(t("disabled"));
    } else {
      const data = await gql<Record<string, string[]>>(
        purpose === "enable" ? ENABLE_SECOND_FACTOR_MUTATION : REGENERATE_RECOVERY_CODES_MUTATION,
        variables,
      );
      setCodes(Object.values(data)[0]!);
      if (purpose === "enable") toast.success(t("enabled"));
    }
    reset();
    router.refresh();
  }

  async function forget() {
    setError(null);
    try {
      await gql(FORGET_TRUSTED_DEVICES_MUTATION);
      toast.success(t("devicesForgotten"));
      router.refresh();
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(codes!.join("\n"));
    toast.success(t("copied"));
  }

  return (
    <Card id="security">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("title")}
          <Badge variant={settings.enabled ? "success" : "outline"}>
            {settings.enabled ? t("on") : t("off")}
          </Badge>
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {codes ? (
          <>
            <p className="font-medium">{t("codesTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("codesText")}</p>
            <ul className="grid grid-cols-2 gap-1 rounded-lg border bg-muted/50 p-3 font-mono text-sm">
              {codes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={copy}>
                {t("copy")}
              </Button>
              <Button onClick={() => setCodes(null)}>{t("codesDone")}</Button>
            </div>
          </>
        ) : challenge ? (
          <SecondFactorStep
            challenge={challenge}
            onSubmit={confirm}
            onRestart={reset}
            allowRecovery={purpose !== "enable"}
          />
        ) : purpose ? (
          <form onSubmit={start} className="flex flex-col gap-3" noValidate>
            <FormField id="securityPassword" label={t("password")} error={error}>
              <Input
                id="securityPassword"
                name="securityPassword"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={busy}>
                {t("continue")}
              </Button>
              <Button type="button" variant="outline" onClick={reset}>
                {t("cancel")}
              </Button>
            </div>
          </form>
        ) : settings.enabled ? (
          <>
            <p className="text-sm text-muted-foreground">
              {t("codesLeft", { count: settings.recoveryCodesLeft })}
              <br />
              {t("devices", { count: settings.trustedDevices })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setPurpose("codes")}>
                {t("newCodes")}
              </Button>
              {settings.trustedDevices > 0 && (
                <Button variant="outline" onClick={forget}>
                  {t("forgetDevices")}
                </Button>
              )}
              <Button variant="outline" onClick={() => setPurpose("disable")}>
                {t("disable")}
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </>
        ) : (
          <div>
            <Button onClick={() => setPurpose("enable")}>{t("enable")}</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
