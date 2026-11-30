// Home hero: a looping replay of two exchanges. The strings are the gateway's replies as recorded in the repository's README. It plays at twice the link speed, can be paused, and shows as plain text under reduced motion.
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useMedia } from "@/hooks/use-media";
import { cn } from "@/lib/utils";

type Kind = "tx" | "rx" | "rx-err" | "note";
interface Step { kind: Kind; text: string; gap: number }
interface Row { id: number; kind: Kind; text: string }

const STEPS: readonly Step[] = [
  { kind: "tx", text: "WX:97035", gap: 500 },
  { kind: "rx", text: "Overnight: Slight Chance Light Rain, 44F, wind 5 mph NE Sunday: Light Rain, 49F, wind 3 mph NE ALERTS: none N0CALL", gap: 2200 },
  { kind: "tx", text: "MSG N4HUR:BRIDGE OUT ON ROUTE 9", gap: 500 },
  { kind: "rx-err", text: "ERR:SEPARATOR KEY:MSG:N4HUR:BRIDGE OUT ON ROUTE 9 N0CALL", gap: 900 },
  { kind: "note", text: "The ghost line names the exact line to key. The operator keys it.", gap: 900 },
  { kind: "tx", text: "MSG:N4HUR:BRIDGE OUT ON ROUTE 9", gap: 500 },
  { kind: "rx", text: "QUEUED MSG TO N4HUR N0CALL", gap: 3600 },
];
const BUDGET = 256;
const MS_PER_CHAR = 1000 / 30 / 2;
const utf8 = new TextEncoder();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const STATIC: Row[] = STEPS.map((s, i) => ({ id: i, ...s }));
const STYLE: Record<Kind, string> = {
  tx: "text-term-ink before:content-['>_'] before:text-term-dim",
  rx: "text-term-rx before:content-['<_'] before:text-term-dim",
  "rx-err": "text-term-warn before:content-['<_'] before:text-term-dim",
  note: "font-sans text-term-dim",
};

export function HeroReplay() {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [rows, setRows] = useState<Row[]>(STATIC);
  const [bytes, setBytes] = useState(utf8.encode(STEPS[STEPS.length - 1]!.text).length);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  useEffect(() => {
    if (reduced) { setRows(STATIC); return; }
    let live = true;
    const hold = async (ms: number) => { await sleep(ms); while (live && pausedRef.current) await sleep(150); };
    void (async () => {
      let first = true;
      while (live) {
        // The prerendered transcript stays readable for a few seconds after hydration before the first replay starts.
        if (first) { await hold(4500); first = false; if (!live) return; }
        setRows([]);
        setBytes(0);
        for (const [id, s] of STEPS.entries()) {
          if (!live) return;
          setRows((r) => [...r, { id, kind: s.kind, text: "" }]);
          let shown = "";
          for (const ch of s.text) {
            if (!live) return;
            shown += ch;
            setRows((r) => r.map((x) => (x.id === id ? { ...x, text: shown } : x)));
            if (s.kind === "rx" || s.kind === "rx-err") setBytes(utf8.encode(shown).length);
            await hold(s.kind === "note" ? 8 : MS_PER_CHAR);
          }
          await hold(s.gap);
        }
      }
    })();
    return () => { live = false; };
  }, [reduced]);

  return (
    <figure className="m-0 overflow-hidden rounded-xl bg-term text-term-ink shadow-[0_24px_48px_-28px_oklch(0.2_0.02_160/0.5)] ring-1 ring-term-line">
      <div className="flex items-center justify-between gap-3 border-b border-term-line px-4 py-2.5 font-sans text-[13px]">
        <p className="m-0 min-w-0 truncate text-term-ink">Recorded exchange</p>
        {!reduced && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            className="inline-flex min-h-9 max-sm:min-h-11 pointer-coarse:min-h-11 items-center gap-1.5 rounded-md border border-term-line bg-term-2 px-3 text-xs text-term-ink transition-colors hover:bg-term-line focus-visible:ring-2 focus-visible:ring-term-ghost/70 focus-visible:outline-none"
          >
            {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
            {paused ? "Play" : "Pause"}
          </button>
        )}
      </div>
      <div className="h-[19rem] overflow-hidden px-5 py-4 font-mono text-[13.5px] leading-[1.7] break-words sm:h-[21rem] sm:text-sm" role="img" aria-label="A recorded exchange. The operator keys WX:97035 and gets a forecast signed N0CALL. A message line with a space instead of a colon gets a ghost line naming the corrected line, and the corrected line is accepted.">
        <div aria-hidden="true">
          {rows.map((r) => <p key={r.id} className={cn("m-0 whitespace-pre-wrap", STYLE[r.kind])}>{r.text}</p>)}
        </div>
      </div>
      <figcaption className="grid gap-2 border-t border-term-line px-5 py-3.5 font-sans text-xs text-term-dim">
        <span className={cn("flex items-center gap-3 font-mono", bytes > BUDGET && "text-term-warn")}>
          <span aria-hidden="true" className="h-1.5 w-28 overflow-hidden rounded-full bg-term-line"><span className="block h-full rounded-full bg-term-rx" style={{ width: `${Math.min(100, (bytes / BUDGET) * 100)}%` }} /></span>
          <span className="tabular-nums">{bytes} of {BUDGET} bytes</span>
        </span>
        <span>Recorded exchange, replayed at 2x. Weather wording changes with each NOAA update.</span>
      </figcaption>
    </figure>
  );
}
