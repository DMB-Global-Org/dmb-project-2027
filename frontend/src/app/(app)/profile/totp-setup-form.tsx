"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { CodeInput } from "@/components/code-input";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gql } from "@/lib/graphql/client";
import { CONFIRM_TOTP_MUTATION } from "@/lib/graphql/operations";
import { ApiError } from "@/lib/graphql/errors";
import type { TotpSetup } from "@/lib/graphql/types";
import { useApiErrorText } from "@/lib/use-api-error";

/** The QR code of a new app, then its name and first code (decision 127). */
export function TotpSetupForm({
  setup,
  onDone,
  onCancel,
}: {
  setup: TotpSetup;
  /** `added` is false when the setup ran out and has to be started again. */
  onDone: (added: boolean) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("security");
  const ts = useTranslations("secondStep");
  const errorText = useApiErrorText();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm(value: string) {
    // The last digit sends the form, unless the app still has no name.
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await gql(CONFIRM_TOTP_MUTATION, { code: value, name: name.trim() });
      onDone(true);
    } catch (e) {
      if (e instanceof ApiError && e.code === "SECOND_FACTOR_EXPIRED") {
        onDone(false);
        return;
      }
      setCode("");
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6) void confirm(code);
      }}
      className="flex flex-col gap-3"
      noValidate
    >
      <p className="text-sm text-muted-foreground">{t("appScan")}</p>
      {/* A data address made by the API: nothing for the image optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={setup.qrCode}
        alt={t("appQr")}
        width={220}
        height={220}
        className="self-center rounded-lg bg-white p-1"
      />
      <p className="text-sm text-muted-foreground">{t("appKey")}</p>
      <p className="rounded-lg border bg-muted/50 p-3 text-center font-mono text-sm break-all select-all">
        {setup.secret.replace(/(.{4})/g, "$1 ").trim()}
      </p>
      <FormField id="appName" label={t("appName")}>
        <Input id="appName" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      </FormField>
      <p className="text-sm text-muted-foreground">{t("appNameHint")}</p>
      <CodeInput
        value={code}
        onChange={(value) => {
          setCode(value);
          setError(null);
        }}
        onComplete={confirm}
        disabled={busy}
        invalid={Boolean(error)}
        label={ts("appCodeLabel")}
        digitLabel={(n) => ts("digit", { n })}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} disabled={code.length < 6 || !name.trim()}>
          {t("appConfirm")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
