// Fade-up on scroll for one block; delay staggers siblings.
import type { CSSProperties, ReactNode } from "react";
import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";

export function Reveal({ as: Tag = "div", delay = 0, className, children }: { as?: "div" | "li" | "p" | "dl"; delay?: number; className?: string; children: ReactNode }) {
  const { ref, className: rc } = useReveal<HTMLElement>();
  return <Tag ref={ref as never} style={{ "--d": `${delay}ms` } as CSSProperties} className={cn(rc, className)}>{children}</Tag>;
}
