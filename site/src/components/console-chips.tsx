// Example lines for the demo console, grouped by purpose. A chip fills the input and never sends.
import { useRef, useState, type KeyboardEvent } from "react";
import { CHIP_GROUPS } from "@/lib/console";
import { cn } from "@/lib/utils";

interface Props { onPick: (line: string) => void; dense?: boolean }

export function ConsoleChips({ onPick, dense }: Props) {
  // One tab stop per group; the arrow keys move inside it.
  const [active, setActive] = useState<Record<string, number>>({});
  const rows = useRef<Record<string, HTMLUListElement | null>>({});

  const onKey = (e: KeyboardEvent, id: string, count: number, i: number) => {
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % count
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + count) % count
      : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    setActive((a) => ({ ...a, [id]: to }));
    rows.current[id]?.querySelectorAll<HTMLButtonElement>("button")[to]?.focus();
  };

  return (
    <div role="group" aria-label="Example lines" className={cn("divide-y divide-border/70 overflow-hidden rounded-xl border bg-card text-card-foreground", dense && "divide-term-line rounded-lg border-term-line bg-term-2 text-term-ink")}>
      {CHIP_GROUPS.map((g) => (
        <div key={g.id} role="group" aria-labelledby={`chips-${g.id}`} className="grid gap-x-4 gap-y-1.5 px-3.5 py-2.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-center">
          <p id={`chips-${g.id}`} className={cn("m-0 font-mono text-xs font-semibold text-muted-foreground", dense && "text-term-dim")}>{g.label}</p>
          <ul
            ref={(el) => { rows.current[g.id] = el; }}
            className="-mx-1 flex list-none gap-1.5 overflow-x-auto px-1 py-0.5 pb-1.5 max-sm:pr-8 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] sm:flex-wrap sm:overflow-visible sm:pb-0.5 [scrollbar-width:thin]"
          >
            {g.chips.map((c, i) => (
              <li key={c.line} className="shrink-0">
                <button
                  type="button"
                  title={c.what}
                  tabIndex={(active[g.id] ?? 0) === i ? 0 : -1}
                  onFocus={() => setActive((a) => (a[g.id] === i ? a : { ...a, [g.id]: i }))}
                  onKeyDown={(e) => onKey(e, g.id, g.chips.length, i)}
                  onClick={() => onPick(c.line)}
                  aria-label={`${c.line}. ${c.what}`}
                  className={cn(
                    "h-8 rounded-md border bg-background max-sm:h-11 pointer-coarse:h-11 px-2.5 font-mono text-[12.5px] whitespace-nowrap text-foreground transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    dense && "border-term-line bg-term text-term-ink hover:bg-term-line focus-visible:ring-term-ghost/60",
                  )}
                >
                  {c.line}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
