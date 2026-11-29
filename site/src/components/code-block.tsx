// A labelled dark block for verbatim snippets from the repo. Lines keep their shape; the block scrolls and takes focus when a line is wider than the box.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Code({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cn("m-0 flex flex-col overflow-hidden rounded-lg border border-term-line bg-term text-term-ink", className)}>
      <figcaption className="border-b border-term-line bg-term-2 px-3.5 py-2 font-mono text-[12px] text-term-dim">{label}</figcaption>
      <pre tabIndex={0} className="flex-1 overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-[1.7] whitespace-pre focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-term-ghost">{children}</pre>
    </figure>
  );
}
