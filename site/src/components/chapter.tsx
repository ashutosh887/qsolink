// Page structure for the sections below the hero: a numbered chapter with a sticky rail, and its heading.
import type { ReactNode } from "react";
import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";

type Tone = "plain" | "tint" | "dark";

export function Chapter({ id, anchor, n, label, tone = "plain", compact, children }: { id: string; anchor?: string; n: string; label: string; tone?: Tone; compact?: boolean; children: ReactNode }) {
  const dark = tone === "dark";
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className={cn(
        compact ? "py-7 sm:py-20" : "py-8 sm:py-24",
        tone === "tint" && "border-y bg-muted/50",
        dark && "bg-term text-term-ink",
      )}
    >
      <div className="mx-auto grid max-w-6xl gap-3 px-5 sm:gap-5 sm:px-6 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-12">
        <p className="flex items-baseline gap-3 lg:sticky lg:top-24 lg:block lg:self-start">
          <span className={cn("block font-mono text-[13px] font-semibold tabular-nums lg:text-[3.25rem] lg:leading-none lg:tracking-tighter", dark ? "text-term-ghost" : "text-signal")}>{n}</span>
          <span className={cn("block font-mono text-[12px] tracking-[0.14em] uppercase lg:mt-3", dark ? "text-term-dim" : "text-muted-foreground")}>{label}</span>
        </p>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

export function Head({ id, title, dark, children, className }: { id: string; title: string; dark?: boolean; children?: ReactNode; className?: string }) {
  const { ref, className: rc } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={cn("max-w-2xl", rc, className)}>
      <h2 id={id} className="text-[clamp(1.75rem,4vw,3rem)] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">{title}</h2>
      {children && <p className={cn("mt-3 text-[16px] leading-relaxed text-pretty sm:mt-4 sm:text-[18px]", dark ? "text-term-dim" : "text-muted-foreground")}>{children}</p>}
    </div>
  );
}
