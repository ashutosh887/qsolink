// "Start here" strip above the composer: four missions that load one line each and tick on a real reply, the instructions for the next one in plain sight, and the one-click Disaster day.
import { Check, Play, Square } from "lucide-react";
import { FOCUS } from "@/components/composer";
import { MISSIONS, activeMission, type Progress } from "@/lib/missions";
import { cn } from "@/lib/utils";

interface Props { progress: Progress; onLoad: (line: string) => void; scripting: boolean; disabled: boolean; onScript: () => void }

export function MissionStrip({ progress, onLoad, scripting, disabled, onScript }: Props) {
  const count = progress.done.size;
  const active = activeMission(progress);
  return (
    <div className="flex flex-col gap-x-4 gap-y-2 border-b border-term-line px-4 py-2.5 sm:px-5 lg:flex-row lg:flex-wrap lg:items-center">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 lg:justify-start">
        <p className="m-0 font-sans text-[13px] font-semibold whitespace-nowrap text-term-ink">Start here: <span className="tabular-nums">{count} of {MISSIONS.length}</span> done</p>
        <button
          type="button"
          onClick={() => { if (!disabled || scripting) onScript(); }}
          aria-disabled={disabled && !scripting}
          className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-md border border-term-ghost/50 bg-term-2 px-3 font-sans text-[13px] whitespace-nowrap text-term-ghost transition-colors hover:bg-term-line aria-disabled:opacity-50 lg:min-h-9 lg:order-last lg:ml-auto", FOCUS)}
        >
          {scripting ? <Square className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
          {scripting ? "Stop Disaster day" : "Not sure? Run Disaster day"}
        </button>
      </div>
      <ol aria-label="Missions" className="relative m-0 flex min-w-0 list-none gap-2 overflow-x-auto p-0 pb-0.5 [scrollbar-width:thin] lg:flex-1 lg:flex-wrap lg:overflow-visible">
        {MISSIONS.map((m, i) => {
          const done = progress.done.has(m.id);
          const waiting = m.id === "recover" && progress.pending !== null && !done;
          return (
            <li key={m.id} className="shrink-0">
              <button
                type="button"
                onClick={() => { if (!scripting) onLoad(waiting && progress.pending ? progress.pending : m.line); }}
                aria-disabled={scripting}
                className={cn("relative inline-flex min-h-11 items-center gap-2 rounded-md border bg-term-2 pr-3 pl-2 font-sans text-[13px] whitespace-nowrap text-term-ink transition-colors hover:bg-term-line aria-disabled:opacity-50 lg:min-h-9", FOCUS, done ? "border-term-rx/50" : "border-term-line")}
              >
                <span aria-hidden="true" className={cn("grid size-6 shrink-0 place-items-center rounded-full border font-mono text-xs tabular-nums", done ? "border-term-rx bg-term-rx text-term" : "border-term-line text-term-dim")}>
                  {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                {m.title}
                <span className="sr-only">{done ? ", done" : waiting ? ", now send the ghost line" : ""}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="m-0 w-full font-sans text-[13px] leading-snug text-term-dim lg:order-last">
        {active
          ? <><b className="font-semibold text-term-ink">{active.mission.title}.</b> {active.waiting && progress.pending ? `Press Use on the ghost line, or pick this mission, then send ${progress.pending}.` : active.mission.how}</>
          : "All four done. Key your own lines, or run Disaster day."}
      </p>
    </div>
  );
}
