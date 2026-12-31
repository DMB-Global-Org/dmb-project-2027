"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LanguageFromLink } from "@/components/language-from-link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { gql } from "@/lib/graphql/client";
import { CONFIRM_CONTACT_EMAIL_MUTATION } from "@/lib/graphql/operations";

type State = "working" | "done" | "invalid" | "error";

/**
 * Opening the link is the confirmation (decision 136). It is sent by the
 * browser, so a mail scanner that only downloads the page confirms nothing.
 */
export function ConfirmView({ token, lang }: { token: string; lang: string | null }) {
  const t = useTranslations("confirm");
  const [state, setState] = useState<State>("working");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    void gql<{ confirmContactEmail: boolean }>(CONFIRM_CONTACT_EMAIL_MUTATION, { token })
      .then(({ confirmContactEmail }) => (confirmContactEmail ? "done" : "invalid") as State)
      .catch(() => "error" as State)
      .then((result) => !gone && setState(result));
    return () => {
      gone = true;
    };
  }, [token, attempt]);

  return (
    <Card>
      <LanguageFromLink lang={lang} />
      <CardHeader>
        <CardTitle className="text-xl" role="status">
          {t(`${state}Title`)}
        </CardTitle>
        <CardDescription>{t(`${state}Text`)}</CardDescription>
        {state === "error" && (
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
      </CardHeader>
    </Card>
  );
}
