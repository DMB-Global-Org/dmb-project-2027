import type { ReactNode } from "react";

/** A titled block of the actions card; separated from the previous one by a line. */
export function Section({
  title,
  children,
  grouped,
}: {
  title: string;
  children: ReactNode;
  /** Part of a bigger section: no separator of its own. */
  grouped?: boolean;
}) {
  return (
    <section
      className={
        grouped
          ? "flex flex-col gap-2"
          : "flex flex-col gap-2 border-t pt-4 first:border-t-0 first:pt-0"
      }
    >
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}
