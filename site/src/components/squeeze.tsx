// The squeeze band: one recorded live run of a cut reply against the squeezed rewrite, with its byte counts.
import { Ext } from "@/components/ext";

// Texts and byte counts are copied from docs/adaption-runs.md (recorded 29 Nov 2026, deepseek-v4-flash, 4.5 s).
const CUT_HEAD = "Typhoon warning for Leyte. Storm surge of 3 m expected by 06:00 along the east coast. Evacuate to the Palo school shelter now, use Route 1 inland, and bring water for 3 days. Do not use the coast road, the Tanauan bridge is closed. Roads to";
const SQUEEZED = "Typhoon Leyte. Surge 3m 06:00 east coast. Evacuate Palo school shelter via Route 1, bring 3d water. Tanauan bridge closed. Roads Tacloban may flood. Shelters Palo/Tanauan/Dulag open. Boats stop till warning ends. Radio on, hourly updates. N0CALL";

function Pane({ title, bytes, good, children }: { title: string; bytes: number; good?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-lg border bg-card p-4 sm:p-6">
      <p className="text-[13px] font-medium text-muted-foreground">{title}</p>
      <p className={`mt-1 text-[2.5rem] leading-none font-semibold tracking-[-0.04em] tabular-nums${good ? " text-signal" : ""}`}>{bytes} <span className="text-[1rem] font-medium tracking-normal text-muted-foreground">bytes</span></p>
      <p className="mt-4 flex-1 font-mono text-[12.5px] leading-[1.7] break-words sm:text-[13px]">{children}</p>
    </div>
  );
}

export function Squeeze() {
  return (
    <>
      <div className="mt-8 grid items-stretch gap-3 sm:mt-10 md:grid-cols-2 md:gap-5">
        <Pane title="Cut at the budget" bytes={256}>
          {CUT_HEAD}
          <mark className="rounded-sm bg-destructive/15 px-1 font-semibold text-red-700 dark:text-destructive">…TX CUT</mark> N0CALL
        </Pane>
        <Pane title="Squeezed to fit" bytes={245} good>
          {SQUEEZED}
        </Pane>
      </div>
      <div className="mt-6 grid max-w-3xl gap-3 text-[15px] leading-relaxed text-muted-foreground">
        <p>
          The source answer is 409 bytes and the budget is 256. A code check keeps the rewrite only if it fits and every number in the source survives. Otherwise the cut reply goes out. The check cannot tell that &ldquo;3 days&rdquo; became &ldquo;3d&rdquo;. It compares digit runs only.
        </p>
        <p>
          The first model, deepseek-v4-flash, fit at most 2 of 9 tries. The gateway now uses glm-5.3-flash in up to three passes, and 12 of 12 live tries fit. Ending a line with <code className="font-mono text-[0.9em] text-foreground">LANG:</code> and a language code asks for another language: <code className="font-mono text-[0.9em] text-foreground">WX:97035 LANG:TL</code> returned Tagalog in 119 bytes with every number and the callsign kept.
        </p>
        <p>
          The example above is the first run, on 29 Nov 2026 with deepseek-v4-flash. The glm-5.3-flash runs are in the log. Model steps run only where a key is set and <code className="font-mono text-[0.9em] text-foreground">QSOLINK_ADAPTION=1</code>. On this site they are capped per visitor, hour and day. <Ext href="https://github.com/ashutosh887/qsolink/blob/main/docs/adaption-runs.md">Run log</Ext>
        </p>
      </div>
    </>
  );
}
