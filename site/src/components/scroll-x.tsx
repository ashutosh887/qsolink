// A wide image or table that scrolls sideways on small screens, with a visible hint.
import type { ReactNode } from "react";

export function ScrollX({ children, label = "Scroll to see the full dashboard" }: { children: ReactNode; label?: string }) {
  return (
    <div>
      <p className="mb-2 text-[13px] text-muted-foreground sm:hidden" aria-hidden="true">{label}.</p>
      <div tabIndex={0} role="group" aria-label={label} className="overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        {children}
      </div>
    </div>
  );
}
