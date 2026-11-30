// The radio room's right rail: what the last reply meant in plain English, the gateway's checks (collapsible), the reply size against the budget and the link status.
import { useState } from "react";
import { checkText, checksSummary, type Decision } from "@/lib/console";
import type { Meaning } from "@/lib/explain";
import { expandReading } from "@/lib/expand";
import { cn } from "@/lib/utils";
import { FOCUS, PANEL_TITLE } from "@/components/composer";

export type Link = "idle" | "transmitting" | "receiving" | "fade" | "drop";
const LINK_TONE: Record<Link, string> = { idle: "text-term-ink", transmitting: "text-term-warn", receiving: "text-term-rx", fade: "text-term-warn", drop: "text-term-bad" };
const MEANING_TONE: Record<Meaning["tone"], string> = { ok: "border-term-rx/40", ghost: "border-term-warn/50", lost: "border-term-bad/50" };

interface Props {
  contained: boolean;
  meaning: { m: Meaning; line: string; reply: string } | null;
  checks: readonly Decision[];
  wide: boolean;
  bytes: number;
  settled: number;
  budget: number;
  link: Link;
  callsign: string | null;
  airMs: number | null;
}

export function DemoRail({ contained, meaning, checks, wide, bytes, settled, budget, link, callsign, airMs }: Props) {
  const [open, setOpen] = useState<boolean | null>(null);
  const showChecks = open ?? wide;
  const ratio = Math.min(1, bytes / budget);
  const blocked = checks.some((d) => d.decision === "block");
  const expanded = meaning ? expandReading(meaning.reply) : null;

  return (
    <aside aria-label="What happened" className={cn("grid content-start gap-5 border-t border-term-line px-4 py-4 sm:px-5", contained ? "lg:col-start-2 lg:grid-cols-2" : "lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l")}>
      <section aria-labelledby="rail-meaning" className={cn("rounded-lg border bg-term-2 px-3.5 py-3", meaning ? MEANING_TONE[meaning.m.tone] : "border-term-line", contained && "lg:col-span-2")}>
        <h2 id="rail-meaning" className={PANEL_TITLE}>What the last reply meant</h2>
        <div className="mt-1.5 font-sans">
          {meaning ? (
            <>
              <p className="m-0 text-[15px] leading-snug font-semibold text-term-ink">{meaning.m.title}</p>
              <p className="mt-1 mb-0 text-[13.5px] leading-relaxed text-term-ink/85">{meaning.m.body}</p>
              {expanded && <p className="mt-2 mb-0 font-mono text-[12px] break-words text-term-ink/85"><span className="font-sans text-term-dim">Expanded: </span>{expanded}</p>}
              <p className="mt-2 mb-0 font-mono text-[12px] break-words text-term-dim">You keyed {meaning.line}</p>
            </>
          ) : (
            <p className="m-0 text-[13.5px] leading-relaxed text-term-dim">Key a line and this says, in plain English, what the gateway did and why.</p>
          )}
        </div>
      </section>

      <div>
        <button
          type="button"
          onClick={() => setOpen(!showChecks)}
          aria-expanded={showChecks}
          aria-controls="rail-checks"
          className={cn("flex min-h-11 w-full items-center gap-2 rounded-md text-left font-sans text-[13px] font-semibold lg:min-h-9", blocked ? "text-term-warn" : "text-term-dim", FOCUS)}
        >
          <span aria-hidden="true" className="font-mono">{showChecks ? "-" : "+"}</span>
          {checks.length ? checksSummary(checks) : "Checks on the last reply"}
        </button>
        {(
          <div id="rail-checks" hidden={!showChecks}>
            {checks.length ? (
              <ul className="mt-1 mb-0 grid list-none gap-1.5 p-0 pl-5 font-mono text-[12px] leading-snug">
                {checks.map((d) => <li key={d.check} className={d.decision === "allow" ? "text-term-rx" : "text-term-warn"}>{checkText(d)}</li>)}
              </ul>
            ) : (
              <p className="mt-1 mb-0 pl-5 font-sans text-[13px] text-term-dim">After each reply this lists what the gateway decided: the template, the byte budget and FCC Part 97 signing.</p>
            )}
          </div>
        )}
      </div>

      <div>
        <h2 className={PANEL_TITLE}>Reply size</h2>
        <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-term-line">
          <div className={cn("h-full rounded-full transition-[width] duration-100", ratio > 0.9 ? "bg-term-warn" : "bg-term-rx")} style={{ width: `${ratio * 100}%` }} />
        </div>
        <p className="mt-2 mb-0 font-mono text-xs text-term-dim">
          <span role="meter" aria-label="Reply bytes against the budget" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={settled}>
            <b className="text-[15px] font-semibold text-term-ink tabular-nums">{bytes}</b> of {budget} bytes
          </span>
        </p>
        <p className="mt-1 mb-0 font-sans text-xs text-term-dim">The budget is this demo's setting for 300-baud packet. A longer reply is cut to fit.</p>
      </div>

      <dl aria-label="Link status" className={cn("m-0 grid grid-cols-2 gap-x-4 gap-y-3 font-mono text-xs", contained ? "lg:col-span-2 lg:grid-cols-5" : "lg:grid-cols-1")}>
        {([
          ["Band", "40 m, 7.070 MHz"],
          ["Speed", "300 baud"],
          ["Link", link, LINK_TONE[link]],
          ["Station", callsign ?? "none yet"],
          ["Airtime", airMs === null ? "none yet" : `${(airMs / 1000).toFixed(1)} s`],
        ] as [string, string, string?][]).map(([k, v, tone]) => (
          <div key={k} className="min-w-0">
            <dt className="font-sans text-xs text-term-dim">{k}</dt>
            <dd className={cn("m-0 truncate text-term-ink", tone)}>{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
