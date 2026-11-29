// An inline external link with the page's underline style.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Ext({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} rel="noopener" className={cn("font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground", className)}>{children}</a>;
}
