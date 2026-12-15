import type { ReactNode } from "react";

/** Text with `backticked` parts shown as <code>. Builds React nodes only, never HTML. */
export function richText(text: string): ReactNode[] {
  return text.split("`").map((part, i) =>
    i % 2 === 1 ? (
      <code key={i} className="rounded bg-muted px-1 font-mono text-xs">
        {part}
      </code>
    ) : (
      part
    ),
  );
}
