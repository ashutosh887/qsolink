// Light/dark switch for the navbar. Renders a neutral icon until mounted so server and client markup match.
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

function apply(dark: boolean) {
  const r = document.documentElement;
  r.classList.toggle("dark", dark);
  r.style.colorScheme = dark ? "dark" : "light";
}

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const follow = (e: MediaQueryListEvent) => {
      let chosen: string | null = null;
      try { chosen = localStorage.getItem("theme"); } catch { /* storage blocked */ }
      if (chosen) return;
      apply(e.matches);
      setDark(e.matches);
    };
    mq.addEventListener("change", follow);
    return () => mq.removeEventListener("change", follow);
  }, []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    apply(next);
    setDark(next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch { /* storage blocked */ }
  };
  return (
    <button type="button" onClick={toggle} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title="Toggle theme"
      className={cn("inline-flex size-11 md:size-9 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", className)}>
      {dark === null ? <Sun className="size-[18px] opacity-0" aria-hidden="true" /> : dark ? <Sun className="size-[18px]" aria-hidden="true" /> : <Moon className="size-[18px]" aria-hidden="true" />}
    </button>
  );
}
