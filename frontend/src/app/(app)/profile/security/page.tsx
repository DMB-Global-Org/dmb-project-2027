import { SECOND_FACTOR_SETTINGS_QUERY } from "@/lib/graphql/operations";
import { serverGql } from "@/lib/graphql/server";
import type { SecondFactorSettings } from "@/lib/graphql/types";
import { requireViewer } from "@/lib/graphql/viewer";
import { SecurityCard } from "../security-card";

export default async function SecurityPage() {
  await requireViewer();
  const { secondFactorSettings } = await serverGql<{ secondFactorSettings: SecondFactorSettings }>(
    SECOND_FACTOR_SETTINGS_QUERY,
  );

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <SecurityCard settings={secondFactorSettings} />
    </div>
  );
}
