// Shared page frame: the top navigation, the footer and the GitHub mark they both use.
import { useEffect, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { GhostMark } from "@/components/ghost-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { PAGES, type PageMeta } from "@/pages";
import { cn } from "@/lib/utils";

export const REPO = "https://github.com/ashutosh887/qsolink";
export const BLOB = `${REPO}/blob/main`;
export const TREE = `${REPO}/tree/main`;
export const VIDEO = "https://www.youtube.com/watch?v=lTUVzJzVmjY";
export const BLOG = "https://dev.to/ashutosh887/what-i-learned-about-kiro-by-making-it-answer-ham-radio-in-one-256-byte-turn-3j4";

export function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

const NAV = PAGES.filter((p) => p.path !== "/");
// The "Try it" button already links to the demo, so the desktop link row leaves it out.
const LINKS = NAV.filter((p) => p.path !== "/demo");

function Nav({ page }: { page: PageMeta }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 4);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);
  return (
    <header className={cn("sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md transition-colors", scrolled || open ? "border-border" : "border-transparent")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-6">
        <a href="/" aria-label="QSOLink home" className="flex min-h-11 items-center gap-2.5 text-[16px] font-semibold tracking-tight">
          <GhostMark eye="var(--background)" className="h-6 w-[21px] text-foreground" />
          QSOLink
        </a>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
          {LINKS.map((p) => (
            <a key={p.path} href={p.path} aria-current={p.path === page.path ? "page" : undefined}
              className="rounded-md px-3 py-2 text-[14px] whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground">
              {p.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <a href={REPO} rel="noopener" aria-label="Source on GitHub" className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:size-9">
            <GitHubMark className="size-[18px]" />
          </a>
          <ThemeToggle />
        </div>
        <a href="/demo" className="hidden h-9 items-center rounded-md bg-foreground px-4 text-[14px] font-medium whitespace-nowrap text-background transition-opacity hover:opacity-90 sm:inline-flex">Try it</a>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
          className="-mr-3 -ml-3 inline-flex size-11 items-center justify-center rounded-md hover:bg-muted md:hidden">
          {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="border-t bg-background px-5 pt-2 pb-5 md:hidden">
          {NAV.map((p) => (
            <a key={p.path} href={p.path} aria-current={p.path === page.path ? "page" : undefined}
              className="block border-b py-3.5 text-[16px] text-muted-foreground last:border-b-0 aria-[current=page]:font-medium aria-[current=page]:text-foreground">
              {p.label}
            </a>
          ))}
          <a href="/demo" className="mt-3 flex h-11 items-center justify-center rounded-md bg-foreground text-[15px] font-medium text-background">Try it</a>
        </nav>
      )}
    </header>
  );
}

const SOURCE: [string, string][] = [
  ["Repository", REPO],
  ["Agent and hooks", `${BLOB}/.kiro/agents/qsolink.json`],
  ["Specs", `${TREE}/.kiro/specs`],
  ["Crew app", `${TREE}/crew`],
  ["Dictionary", `${TREE}/dict`],
];
const DATA: [string, string][] = [
  ["NOAA weather.gov", "https://www.weather.gov"],
  ["aprs.fi", "https://aprs.fi"],
  ["Wikipedia", "https://en.wikipedia.org"],
  ["ARRL license data", "https://www.arrl.org"],
];

function FootCol({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[13px] font-medium text-foreground">{title}</p>
      <ul className="mt-3 space-y-2 text-[14px] text-muted-foreground">{children}</ul>
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t bg-muted/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-xs">
          <a href="/" className="flex min-h-11 items-center gap-2.5 text-[16px] font-semibold tracking-tight">
            <GhostMark eye="var(--muted)" className="h-6 w-[21px] text-foreground" />
            QSOLink
          </a>
          <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">An HF gateway for when the internet is down.</p>
        </div>
        <FootCol title="Pages">
          {NAV.map((p) => <li key={p.path}><a href={p.path} className="hover:text-foreground">{p.label}</a></li>)}
        </FootCol>
        <FootCol title="Source">
          {SOURCE.map(([t, h]) => <li key={t}><a href={h} rel="noopener" className="hover:text-foreground">{t}</a></li>)}
        </FootCol>
        <FootCol title="Data">
          {DATA.map(([t, h]) => <li key={t}><a href={h} rel="noopener" className="hover:text-foreground">{t}</a></li>)}
        </FootCol>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-5 text-[13px] text-muted-foreground sm:px-6">
          <p>MIT license. Written for FCC Part 97.</p>
          <p>Made with Kiro.</p>
        </div>
      </div>
    </footer>
  );
}

export function Layout({ page, children }: { page: PageMeta; children: ReactNode }) {
  return (
    <>
      <a href="#main" className="fixed top-3 left-3 z-50 inline-flex min-h-11 min-w-11 -translate-y-[200%] items-center justify-center rounded-md bg-foreground px-4 text-background focus:translate-y-0">Skip to content</a>
      <Nav page={page} />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}

// The opening block of every page below home: a short title and one line under it.
export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <section className="border-b">
      <div className="mx-auto max-w-6xl px-5 pt-16 pb-12 sm:px-6 sm:pt-24 sm:pb-16">
        <p className="text-[14px] font-medium text-signal">{eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.05] font-semibold tracking-[-0.035em] text-balance">{title}</h1>
        {children && <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-pretty text-muted-foreground sm:text-[19px]">{children}</p>}
      </div>
    </section>
  );
}
