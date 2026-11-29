// Page structure for a content section: an optional small label, the section body and its heading.
import type { ReactNode } from "react";
import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";

type Tone = "plain" | "tint" | "dark";

// `n` is accepted so existing callers compile; the section number is no longer shown.
export function Chapter({ id, anchor, label, tone = "plain", compact, children }: { id: string; anchor?: string; n?: string; label?: string; tone?: Tone; compact?: boolean; children: ReactNode }) {
  const dark = tone === "dark";
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className={cn(
        compact ? "py-10 sm:py-16" : "py-12 sm:py-20",
        tone === "tint" && "border-y bg-muted/50",
        dark && "bg-term text-term-ink",
      )}
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        {label && <p className={cn("mb-3 font-mono text-[12px] tracking-[0.14em] uppercase", dark ? "text-term-dim" : "text-muted-foreground")}>{label}</p>}
        {children}
      </div>
    </section>
  );
}

export function Head({ id, title, dark, children, className }: { id: string; title: string; dark?: boolean; children?: ReactNode; className?: string }) {
  const { ref, className: rc } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={cn("max-w-2xl", rc, className)}>
      <h2 id={id} className="text-[clamp(1.6rem,3.4vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.025em] text-balance">{title}</h2>
      {children && <p className={cn("mt-3 text-[16px] leading-relaxed text-pretty sm:text-[17px]", dark ? "text-term-dim" : "text-muted-foreground")}>{children}</p>}
    </div>
  );
}
