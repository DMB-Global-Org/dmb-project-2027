"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { gql } from "@/lib/graphql/client";
import {
  PREVIEW_MESSAGE_QUERY,
  RESET_MESSAGE_MUTATION,
  SAVE_MESSAGE_MUTATION,
  SEND_TEST_MESSAGE_MUTATION,
} from "@/lib/graphql/operations";
import type { MessagePreview, MessageText } from "@/lib/graphql/types";
import { errorField, useApiErrorText } from "@/lib/use-api-error";

/** The groups of the list; a kind not named here lands in the last one. */
const GROUPS: { id: string; matches: RegExp }[] = [
  { id: "accounts", matches: /^(INVITATION_|ACCOUNT_SETUP|PROFILE_COMPLETED|PROMOTED)/ },
  { id: "security", matches: /^(PASSWORD_|EMAIL_VERIFICATION|SECOND_FACTOR_)/ },
  { id: "structure", matches: /^(RECOMMENDER_|CARETAKER_NEW|CARETAKER_PREVIOUS)/ },
  { id: "contacts", matches: /./ },
];

const groupOf = (kind: string) => GROUPS.find((group) => group.matches.test(kind))!.id;

export function MessageTexts({ texts }: { texts: MessageText[] }) {
  const t = useTranslations("messages");
  const format = useFormatter();
  const [editing, setEditing] = useState<string | null>(null);

  return GROUPS.map(({ id }) => (
    <Card key={id}>
      <CardHeader>
        <CardTitle>{t(`groups.${id}`)}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        {texts
          .filter((text) => groupOf(text.kind) === id)
          .map((text) => (
            <div key={text.kind} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{t(`kinds.${text.kind}`)}</p>
                  <p className="text-xs text-muted-foreground">
                    {text.createdAt
                      ? t("version", {
                          version: text.version,
                          date: format.dateTime(new Date(text.createdAt), { dateStyle: "medium" }),
                        })
                      : t("builtIn")}
                  </p>
                </div>
                {editing !== text.kind && (
                  <Button variant="outline" onClick={() => setEditing(text.kind)}>
                    {t("edit")}
                  </Button>
                )}
              </div>
              {editing === text.kind && (
                <MessageForm text={text} onClose={() => setEditing(null)} />
              )}
            </div>
          ))}
      </CardContent>
    </Card>
  ));
}

function MessageForm({ text, onClose }: { text: MessageText; onClose: () => void }) {
  const t = useTranslations("messages");
  const errorText = useApiErrorText();
  const router = useRouter();
  const own = useLocale();
  const [content, setContent] = useState(text.content);
  const [locale, setLocale] = useState(
    text.content.some((c) => c.locale === own) ? own : text.content[0]!.locale,
  );
  const [preview, setPreview] = useState<MessagePreview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const current = content.find((c) => c.locale === locale)!;

  const change = (field: "subject" | "body", value: string) => {
    setPreview(null);
    setContent((all) => all.map((c) => (c.locale === locale ? { ...c, [field]: value } : c)));
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      // The server names the language that is wrong: show that one.
      const wrong = content.find((c) => c.locale === errorField(e))?.locale;
      if (wrong) setLocale(wrong);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const draft = { kind: text.kind, message: current };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-1" role="group" aria-label={t("messageLanguage")}>
        {content.map((c) => (
          <Button
            key={c.locale}
            size="sm"
            variant={c.locale === locale ? "default" : "outline"}
            aria-pressed={c.locale === locale}
            onClick={() => {
              setLocale(c.locale);
              setPreview(null);
              setError("");
            }}
          >
            {t(`locales.${c.locale}`)}
          </Button>
        ))}
      </div>
      <FormField id={`${text.kind}-subject`} label={t("subject")}>
        <Input
          id={`${text.kind}-subject`}
          value={current.subject}
          onChange={(e) => change("subject", e.target.value)}
        />
      </FormField>
      <FormField id={`${text.kind}-body`} label={t("body")}>
        <Textarea
          id={`${text.kind}-body`}
          rows={12}
          value={current.body}
          onChange={(e) => change("body", e.target.value)}
        />
      </FormField>
      <p className="text-xs text-muted-foreground">
        {t("placeholders", {
          all: text.placeholders.map((p) => `{${p}}`).join(" "),
          required: text.required.map((p) => `{${p}}`).join(" "),
        })}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {preview && (
        <div className="rounded-lg border p-3 text-sm">
          <p className="font-medium">{preview.subject}</p>
          <p className="mt-2 break-words whitespace-pre-line">{preview.text}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy}
          onClick={() =>
            run(async () => {
              await gql(SAVE_MESSAGE_MUTATION, { kind: text.kind, content });
              toast.success(t("saved"));
              router.refresh();
              onClose();
            })
          }
        >
          {t("save")}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const { previewMessageText } = await gql<{ previewMessageText: MessagePreview }>(
                PREVIEW_MESSAGE_QUERY,
                draft,
              );
              setPreview(previewMessageText);
            })
          }
        >
          {t("preview")}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await gql(SEND_TEST_MESSAGE_MUTATION, draft);
              toast.success(t("testSent"));
            })
          }
        >
          {t("sendTest")}
        </Button>
        {text.version > 0 && (
          <Button
            variant="outline"
            disabled={busy}
            // The second press restores.
            onClick={() =>
              restoring
                ? void run(async () => {
                    await gql(RESET_MESSAGE_MUTATION, { kind: text.kind });
                    toast.success(t("saved"));
                    router.refresh();
                    onClose();
                  })
                : setRestoring(true)
            }
          >
            {t(restoring ? "restoreConfirm" : "restore")}
          </Button>
        )}
        <Button variant="outline" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
