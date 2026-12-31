"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LanguageFromLink } from "@/components/language-from-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { gql } from "@/lib/graphql/client";
import { ACCEPT_CARETAKER_CHANGE_MUTATION, CARETAKER_CHANGE_QUERY } from "@/lib/graphql/operations";

type State = "working" | "ask" | "done" | "invalid" | "error";

/**
 * Unlike the address confirmation this one asks first: the person changes who
 * looks after them (decision 162).
 */
export function ChangeView({ token, lang }: { token: string; lang: string | null }) {
  const t = useTranslations("changePartner");
  const [state, setState] = useState<State>("working");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    void gql<{ caretakerChange: { partnerName: string } | null }>(CARETAKER_CHANGE_QUERY, { token })
      .then(({ caretakerChange }) => {
        if (gone) return;
        setName(caretakerChange?.partnerName ?? "");
        setState(caretakerChange ? "ask" : "invalid");
      })
      .catch(() => !gone && setState("error"));
    return () => {
      gone = true;
    };
  }, [token, attempt]);

  async function accept() {
    setBusy(true);
    try {
      const { acceptCaretakerChange } = await gql<{ acceptCaretakerChange: boolean }>(
        ACCEPT_CARETAKER_CHANGE_MUTATION,
        { token },
      );
      setState(acceptCaretakerChange ? "done" : "invalid");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <LanguageFromLink lang={lang} />
      <CardHeader>
        <CardTitle className="text-xl" role="status">
          {t(`${state}Title`, { name })}
        </CardTitle>
        <CardDescription>{t(`${state}Text`, { name })}</CardDescription>
      </CardHeader>
      {(state === "ask" || state === "error") && (
        <CardContent>
          {state === "ask" ? (
            <Button className="w-full" disabled={busy} onClick={accept}>
              {t("confirm")}
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => {
                setState("working");
                setAttempt((n) => n + 1);
              }}
            >
              {t("retry")}
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  );
}
