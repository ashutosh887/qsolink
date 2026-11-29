// The Kiro hook checks under one reply: template, budget and Part 97, each allowed or blocked. Open on wide screens, collapsed on phones.
import { useState } from "react";
import { cn } from "@/lib/utils";
import { checkText, checksSummary, type Decision } from "@/lib/console";

export function ConsoleChecks({ decisions, wide, id }: { decisions: readonly Decision[]; wide: boolean; id: number }) {
  const [open, setOpen] = useState(wide);
  const bad = decisions.some((d) => d.decision === "block");
  const listId = `checks-${id}`;
  return (
    <div className="my-1 pl-4 font-sans text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={listId}
        className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-md text-left text-term-dim transition-colors hover:text-term-ink focus-visible:ring-2 focus-visible:ring-term-ghost/60 focus-visible:outline-none sm:min-h-0", bad && "text-term-warn")}
      >
        <span aria-hidden="true" className="font-mono">{open ? "-" : "+"}</span>
        {checksSummary(decisions)}
      </button>
      {open && (
        <ul id={listId} className="m-0 list-none pl-4 font-mono text-[12px] leading-[1.6]">
          {decisions.map((d) => (
            <li key={d.check} className={d.decision === "allow" ? "text-term-rx" : "text-term-warn"}>{checkText(d)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
