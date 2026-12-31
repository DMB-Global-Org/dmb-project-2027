"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

/**
 * On a wide screen the list and the chosen card stand side by side, fill the
 * window and scroll apart. A narrower one shows one of them: the list, or the
 * card once chosen.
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
  const selected = useSelectedLayoutSegment();
  const open = selected !== null;

  return (
    <div data-fill-screen className="mx-auto flex w-full max-w-7xl flex-col gap-6 lg:min-h-0 lg:flex-1">
      {/* The rules to accept are long: they never push the panes off the window. */}
      <div
        className={`flex-col gap-6 lg:flex lg:max-h-[40dvh] lg:shrink-0 lg:overflow-y-auto ${open ? "hidden" : "flex"}`}
      >
        {header}
      </div>
      <div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[18rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className={`lg:flex lg:min-h-0 lg:flex-col ${open ? "hidden" : ""}`}>{list}</div>
        {/* Keyed: another person's card starts at its top. */}
        <div
          key={selected}
          className={`min-w-0 lg:block lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain ${open ? "" : "hidden"}`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
