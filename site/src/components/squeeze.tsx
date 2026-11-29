// The squeeze band: one recorded live run of a cut reply against the squeezed rewrite, with its byte counts.
import { Reveal } from "@/components/reveal";
import { Ext } from "@/components/ext";
import { cn } from "@/lib/utils";

// Texts and byte counts are copied from docs/adaption-runs.md (recorded 29 Nov 2026, deepseek-v4-flash, 4.5 s).
const CUT_HEAD = "Typhoon warning for Leyte. Storm surge of 3 m expected by 06:00 along the east coast. Evacuate to the Palo school shelter now, use Route 1 inland, and bring water for 3 days. Do not use the coast road, the Tanauan bridge is closed. Roads to";
const SQUEEZED = "Typhoon Leyte. Surge 3m 06:00 east coast. Evacuate Palo school shelter via Route 1, bring 3d water. Tanauan bridge closed. Roads Tacloban may flood. Shelters Palo/Tanauan/Dulag open. Boats stop till warning ends. Radio on, hourly updates. N0CALL";

function Pane({ title, bytes, state, good, children }: { title: string; bytes: number; state: string; good?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col rounded-2xl border bg-card p-4 shadow-xs sm:p-6", good && "border-signal/60")}>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[12px] tracking-[0.14em] text-muted-foreground uppercase">{title}</p>
          <p className="mt-1 text-[2.75rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">{bytes} <span className="text-[1rem] font-medium tracking-normal text-muted-foreground">bytes</span></p>
        </div>
        <p className={cn("rounded-full border px-2.5 py-1 text-[12.5px] font-medium", good ? "border-signal/50 bg-teal-50 text-teal-900" : "text-muted-foreground")}>{state}</p>
      </div>
      <p className="mt-4 flex-1 font-mono text-[12.5px] leading-[1.7] sm:mt-5 sm:text-[13px] sm:leading-[1.75] break-words">{children}</p>
    </div>
  );
}

export function Squeeze() {
  return (
    <>
      <Reveal className="mt-8 grid items-stretch gap-3 sm:mt-10 md:grid-cols-2 md:gap-5">
        <Pane title="Cut" bytes={256} state="Budget 256, text lost">
          {CUT_HEAD}
          <mark className="rounded bg-red-100 px-0.5 text-red-950">…TX CUT</mark> N0CALL
        </Pane>
        <Pane title="Squeezed" bytes={245} state="Fits, no cut" good>
          {SQUEEZED}
        </Pane>
      </Reveal>
      <p className="mt-5 max-w-3xl text-[14.5px] leading-relaxed text-muted-foreground sm:text-[15px]">
        Source answer: 409 bytes. A code check keeps the rewrite only if it fits and keeps every number. Otherwise the cut reply goes out. The check cannot tell that &ldquo;3 days&rdquo; became &ldquo;3d&rdquo;. It only requires every digit run to survive.
      </p>
      <p className="mt-3 max-w-3xl text-[14.5px] leading-relaxed text-muted-foreground sm:text-[15px]">
        <code className="font-mono text-[0.9em] text-foreground">LANG:&lt;code&gt;</code> at the end of a line asks for the reply in another language. <code className="font-mono text-[0.9em] text-foreground">WX:97035 LANG:TL</code> came back in Tagalog in 119 bytes, with every number and the callsign kept.
      </p>
      <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
        Recorded live run, 29 Nov 2026, model deepseek-v4-flash, 4.5 s. Model steps run only where a key is set and <code className="font-mono text-[0.9em] text-foreground">QSOLINK_ADAPTION=1</code>; this page calls none. <Ext href="https://github.com/ashutosh887/qsolink/blob/main/docs/adaption-runs.md">Run log</Ext>
      </p>
    </>
  );
}
