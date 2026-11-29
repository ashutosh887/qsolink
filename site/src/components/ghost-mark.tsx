// The QSOLink ghost, drawn inline so it takes the current text colour.
import { cn } from "@/lib/utils";

export function GhostMark({ className, eye = "#fff" }: { className?: string; eye?: string }) {
  return (
    <svg viewBox="0 0 48 56" aria-hidden="true" focusable="false" className={cn("shrink-0", className)}>
      <path d="M24 3C12 3 5 12 5 24v27l6-5 6 5 7-5 7 5 6-5 6 5V24C43 12 36 3 24 3z" fill="currentColor" />
      <circle cx="17" cy="23" r="3" fill={eye} />
      <circle cx="31" cy="23" r="3" fill={eye} />
    </svg>
  );
}
