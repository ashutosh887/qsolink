// Page structure for content sections, shared by every page below home so headings and spacing match.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "plain" | "tint" | "dark";

// `n` and `label` are accepted so existing callers compile; neither is shown.
export function Chapter({ id, anchor, tone = "plain", children }: { id: string; anchor?: string; n?: string; label?: string; tone?: Tone; compact?: boolean; children: ReactNode }) {
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className={cn(
        "border-b py-14 sm:py-20",
        tone === "tint" && "bg-muted/40",
        tone === "dark" && "bg-term text-term-ink",
      )}
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-6">{children}</div>
    </section>
  );
}

export function Head({ id, title, dark, children, className }: { id: string; title: string; dark?: boolean; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <h2 id={id} className="text-[clamp(1.5rem,3vw,2.25rem)] leading-[1.15] font-semibold tracking-[-0.025em] text-balance">{title}</h2>
      {children && <p className={cn("mt-3 text-[16px] leading-relaxed text-pretty sm:text-[17px]", dark ? "text-term-dim" : "text-muted-foreground")}>{children}</p>}
    </div>
  );
}

// A plain section: heading, an optional lead paragraph, then the body.
export function Section({ id, anchor, title, lead, tone, children }: { id: string; anchor?: string; title: string; lead?: ReactNode; tone?: Tone; children: ReactNode }) {
  return (
    <Chapter id={id} anchor={anchor} tone={tone}>
      <Head id={id} title={title}>{lead}</Head>
      <div className="mt-8">{children}</div>
    </Chapter>
  );
}
