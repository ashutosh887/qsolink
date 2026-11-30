// Example lines for the radio room, grouped by purpose. A chip fills the input and never sends.
import { useRef, useState, type KeyboardEvent } from "react";
import { CHIP_GROUPS } from "@/lib/console";

interface Props { onPick: (line: string) => void }

export function ConsoleChips({ onPick }: Props) {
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
    <div role="group" aria-label="Example lines" className="divide-y divide-term-line overflow-hidden rounded-lg border border-term-line bg-term-2 text-term-ink">
      {CHIP_GROUPS.map((g) => (
        <div key={g.id} role="group" aria-labelledby={`chips-${g.id}`} className="grid gap-x-4 gap-y-1.5 px-3.5 py-2.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-center">
          <p id={`chips-${g.id}`} className="m-0 font-mono text-xs font-semibold text-term-dim">{g.label}</p>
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
                  className="h-8 rounded-md border border-term-line bg-term px-2.5 font-mono text-[12.5px] whitespace-nowrap text-term-ink transition-colors hover:bg-term-line focus-visible:ring-[3px] focus-visible:ring-term-ghost/60 focus-visible:outline-none max-sm:h-11 pointer-coarse:h-11"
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
