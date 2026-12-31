"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

/**
 * On a wide screen the list and the chosen card stand side by side and scroll
 * apart. A narrower one shows one of them: the list, or the card once chosen.
 */
export function ContactsSplit({
  header,
  list,
  children,
}: {
  header: ReactNode;
  list: ReactNode;
  children: ReactNode;
}) {
  const open = useSelectedLayoutSegment() !== null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className={`flex-col gap-6 lg:flex ${open ? "hidden" : "flex"}`}>{header}</div>
      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div
          className={`lg:sticky lg:top-6 lg:block lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto ${open ? "hidden" : ""}`}
        >
          {list}
        </div>
        <div className={`min-w-0 lg:block ${open ? "" : "hidden"}`}>{children}</div>
      </div>
    </div>
  );
}
