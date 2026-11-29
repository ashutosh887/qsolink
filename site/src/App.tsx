// The QSOLink landing page: what it is, the working gateway console, how it works, measured results, Kiro and Part 97.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, FileCheck2, Server, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Console, LINE_INPUT_ID } from "@/components/console";
import { useReveal } from "@/hooks/use-reveal";
import { GhostMark } from "@/components/ghost-mark";
import { HookLog } from "@/components/hook-log";
import { cn } from "@/lib/utils";

const REPO = "https://github.com/ashutosh887/qsolink";
const BLOB = `${REPO}/blob/main`;

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

// The page's "Try it" links scroll to the console by its anchor; this puts the cursor in the field once it is there.
function focusLine() {
  if (matchMedia("(hover: hover)").matches) setTimeout(() => document.getElementById(LINE_INPUT_ID)?.focus({ preventScroll: true }), 400);
}

function Ext({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} rel="noopener" className={cn("font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground", className)}>{children}</a>;
}

// Fade-up on scroll for one block; delay staggers siblings.
function Reveal({ as: Tag = "div", delay = 0, className, children }: { as?: "div" | "li" | "p" | "dl"; delay?: number; className?: string; children: ReactNode }) {
  const { ref, className: rc } = useReveal<HTMLElement>();
  return <Tag ref={ref as never} style={{ "--d": `${delay}ms` } as CSSProperties} className={cn(rc, className)}>{children}</Tag>;
}

function SectionHead({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  const { ref, className } = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={cn("max-w-2xl", className)}>
      <h2 id={id} className="text-[clamp(1.75rem,3.6vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.025em] text-balance">{title}</h2>
      {children && <p className="mt-3 text-[17px] leading-relaxed text-pretty text-muted-foreground">{children}</p>}
    </div>
  );
}

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 8);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <header className={cn("sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md transition-colors supports-[backdrop-filter]:bg-background/70", scrolled ? "border-border" : "border-transparent")}>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-6">
        <a href="#top" aria-label="QSOLink home" className="group flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <GhostMark eye="var(--background)" className="h-[22px] w-[19px] text-foreground transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:-rotate-6" />
          QSOLink
        </a>
        <nav aria-label="Sections" className="flex items-center gap-1 text-sm text-muted-foreground">
          <a href="#how" className="hidden rounded-md px-3 py-1.5 transition-colors hover:text-foreground sm:block">How it works</a>
          <a href="#results" className="rounded-md px-2.5 py-1.5 transition-colors hover:text-foreground sm:px-3">Results</a>
          <a href="#kiro" className="rounded-md px-2.5 py-1.5 transition-colors hover:text-foreground sm:px-3">Kiro</a>
          <Button asChild variant="outline" size="sm" className="ml-1.5 rounded-full">
            <a href={REPO} rel="noopener"><GitHubMark className="size-3.5" />GitHub</a>
          </Button>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(60%_55%_at_50%_0%,oklch(0.93_0.03_175/0.6),transparent_70%)]" />
      <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] max-w-5xl flex-col justify-center px-5 py-16 text-center sm:px-6 sm:py-20">
        <p className="rise mx-auto mb-5 inline-flex items-center gap-2 self-center rounded-full border bg-background/70 px-3 py-1 text-[13px] text-muted-foreground">
          <span className="size-1.5 rounded-full bg-teal-600" aria-hidden="true" />
          Built with Kiro for amateur radio
        </p>
        <h1 className="rise text-[clamp(2.75rem,8vw,5.5rem)] leading-[1.02] font-semibold tracking-[-0.045em] text-balance">Ask the internet over ham&nbsp;radio.</h1>
        <p style={{ "--d": "80ms" } as CSSProperties} className="rise mx-auto mt-6 max-w-2xl text-[clamp(1.125rem,2.2vw,1.5rem)] leading-relaxed text-pretty text-muted-foreground">
          When the internet is down, key one line on HF and get one signed reply back.
        </p>
        <div style={{ "--d": "140ms" } as CSSProperties} className="rise mt-8 flex flex-wrap items-center justify-center gap-3">
          <a href="#demo" className="inline-flex h-11 items-center rounded-md bg-foreground px-6 text-[15px] font-medium text-background transition-opacity hover:opacity-90">Try the demo</a>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-md border bg-background px-6 text-[15px] font-medium transition-colors hover:bg-muted">View source</a>
        </div>
        <ul style={{ "--d": "200ms" } as CSSProperties} className="rise mx-auto mt-14 grid w-full max-w-4xl gap-6 border-t pt-8 text-left sm:grid-cols-3 sm:gap-8">
          <li>
            <b className="block text-3xl font-semibold tracking-tight tabular-nums">366,243</b>
            <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">US hams hold HF privileges (FCC data via <Ext href="https://www.arrl.org" className="font-normal">ARRL</Ext>, 26 Nov 2026)</span>
          </li>
          <li>
            <b className="block text-3xl font-semibold tracking-tight tabular-nums">98.8%</b>
            <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">of requests answered, against 67.6% for the raw answer</span>
          </li>
          <li>
            <b className="block text-3xl font-semibold tracking-tight">Kiro hooks</b>
            <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">check every reply before it airs. <Ext href={`${BLOB}/.kiro/agents/qsolink.json`} className="font-normal">See the agent file<ArrowUpRight className="ml-0.5 inline size-3.5 align-[-2px]" aria-hidden="true" /></Ext></span>
          </li>
        </ul>
      </div>
      <div id="demo" className="mx-auto max-w-6xl scroll-mt-16 px-4 pt-4 pb-16 sm:px-6 sm:pb-24">
        <Console />
        <p className="mx-auto mt-4 text-center text-[13px] text-muted-foreground">Simulated link. Nothing transmits on air.</p>
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Key one line", body: "One of five templates, sent over HF." },
  { title: "A Kiro agent answers", body: "It fetches the data and replies once." },
  { title: "Hooks check the reply", body: "Over 256 bytes or unsigned? Blocked and rewritten." },
];

function How() {
  return (
    <section id="how" aria-labelledby="h-how" className="scroll-mt-14 py-12 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead id="h-how" title="One line up. One reply down." />
        <ol className="mt-10 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal as="li" delay={i * 90} key={s.title} className="bg-card p-6 sm:p-7">
              <span className="inline-flex size-7 items-center justify-center rounded-full border font-mono text-xs font-semibold text-muted-foreground">{i + 1}</span>
              <h3 className="mt-4 text-[17px] font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts, from NOAA" },
  { t: "POS:<CALLSIGN>", d: "Last position, from aprs.fi" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email" },
];

// Real gateway replies for three slips; the notes are shortened from the console's own quips for each code.
const SLIPS = [
  { id: "separator", label: "Separator", tx: "MSG N4HUR:BRIDGE ON ROUTE 9 OUT", code: "ERR:SEPARATOR", key: "KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT", note: "A space where a colon belongs. The reply carries the corrected line." },
  { id: "case", label: "Case", tx: "wx:97035", code: "ERR:CASE", key: "KEY:WX:97035", note: "Capitals matter." },
  { id: "zip", label: "Bad ZIP", tx: "WX:9703", code: "ERR:BAD ZIP", key: "KEY:WX:97035", note: "A ZIP is five digits." },
];

function Ghost() {
  return (
    <section aria-labelledby="h-ghost" className="border-y bg-muted/50 py-12 sm:py-24">
      <div className="mx-auto grid max-w-6xl items-start gap-10 px-5 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <div>
          <SectionHead id="h-ghost" title="A typo costs minutes. The reply fixes it.">
            Every failure returns a ghost line: the exact line to key next.
          </SectionHead>
          <div className="mt-7 overflow-hidden rounded-xl border bg-card shadow-xs">
            <Table>
              <TableBody>
                {TEMPLATES.map((r) => (
                  <TableRow key={r.t} className="flex flex-col py-2.5 hover:bg-transparent sm:table-row sm:py-0">
                    <TableCell className="block px-4 py-0 font-mono text-[13px] font-semibold whitespace-nowrap sm:table-cell sm:py-3 sm:pr-2">{r.t}</TableCell>
                    <TableCell className="block px-4 pt-0.5 pb-0 text-[14px] whitespace-normal text-muted-foreground sm:table-cell sm:py-3 sm:pl-2">{r.d}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
        <Card className="gap-0 overflow-hidden py-0 shadow-sm lg:mt-6">
          <Tabs defaultValue="separator" className="gap-0">
            <div className="border-b px-4 py-3">
              <TabsList aria-label="Example slips">
                {SLIPS.map((s) => <TabsTrigger key={s.id} value={s.id} className="px-3">{s.label}</TabsTrigger>)}
              </TabsList>
            </div>
            {SLIPS.map((s) => (
              <TabsContent key={s.id} value={s.id} className="p-6 sm:p-7">
                <p className="text-xs font-medium text-muted-foreground">You key</p>
                <p className="mt-2 font-mono text-[14px] break-words">{s.tx}</p>
                <Separator className="my-5" />
                <p className="text-xs font-medium text-muted-foreground">Gateway replies</p>
                <p className="mt-2 font-mono text-[14px] leading-relaxed break-words">
                  {s.code} <mark className="rounded bg-teal-100 px-1 py-0.5 text-teal-950">{s.key}</mark> N0CALL
                </p>
                <p className="mt-5 flex items-start gap-2.5 text-[14px] leading-relaxed text-muted-foreground">
                  <GhostMark eye="var(--card)" className="mt-0.5 h-[17px] w-[15px] text-signal" />
                  {s.note}
                </p>
              </TabsContent>
            ))}
          </Tabs>
        </Card>
      </div>
    </section>
  );
}

const STATS = [
  { value: 98.8, label: "of requests answered within 3 round trips", base: 67.6 },
  { value: 94.7, label: "of malformed requests still answered", base: 0 },
  { value: 100, label: "of replies within 256 bytes", base: 72.3 },
  { value: 100, label: "of replies signed with the callsign", base: 0 },
];
const pct = (n: number) => (n === 100 ? "100%" : `${n.toFixed(1)}%`);

function Results() {
  return (
    <section id="results" aria-labelledby="h-res" className="scroll-mt-14 py-12 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead id="h-res" title="Measured against the raw answer.">
          200 requests, 30 malformed on purpose, 5 runs. The baseline sends the source text as it is.
        </SectionHead>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((s, i) => (
            <Reveal as="li" delay={i * 90} key={s.label}>
              <Card className="h-full gap-0 py-6 shadow-xs motion-safe:transition-[transform,box-shadow] motion-safe:hover:-translate-y-0.5 hover:shadow-md">
                <CardContent className="flex h-full flex-col px-6">
                  <p className="text-[2.5rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">{pct(s.value)}</p>
                  <p className="mt-3 text-[15px] leading-snug text-muted-foreground">{s.label}</p>
                  <div className="mt-auto grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 pt-6 text-[12.5px] text-muted-foreground tabular-nums">
                    <span className="font-medium text-foreground">QSOLink</span>
                    <div aria-hidden="true" className="h-1.5 rounded-full bg-muted"><div className="bar h-full rounded-full bg-foreground" style={{ width: `${s.value}%` }} /></div>
                    <span className="text-right text-foreground">{pct(s.value)}</span>
                    <span>Baseline</span>
                    <div aria-hidden="true" className="h-1.5 rounded-full bg-muted"><div className="bar h-full rounded-full bg-muted-foreground/45" style={{ width: `${s.base}%` }} /></div>
                    <span className="text-right">{s.base.toFixed(1)}%</span>
                  </div>
                </CardContent>
              </Card>
            </Reveal>
          ))}
        </ul>
        <p className="mt-5 text-[13px] text-muted-foreground">
          A stub agent stands in for the model. Full table: <Ext href={`${BLOB}/proof/results.md`}>proof/results.md</Ext>.
        </p>
      </div>
    </section>
  );
}

interface Feature { icon: LucideIcon; title: string; body: string; href: string }
const FEATURES: readonly Feature[] = [
  { icon: FileCheck2, title: "Spec", body: "EARS requirements and 14 correctness properties, each checked by fast-check.", href: `${REPO}/tree/main/.kiro/specs/qsolink-templates` },
  { icon: ShieldCheck, title: "Hooks", body: "Template, byte-budget and Part 97 checks. Exit code 2 blocks a bad reply.", href: `${BLOB}/.kiro/agents/qsolink.json` },
  { icon: Server, title: "MCP servers", body: "NOAA, aprs.fi and a reply tool.", href: `${REPO}/tree/main/mcp` },
  { icon: Users, title: "Kiro Crew", body: "A Crew app polls the gateway and notifies when it is down.", href: "https://github.com/ashutosh887/qsolink-crew" },
  { icon: ShieldCheck, title: "Dev hooks", body: "Run the tests on save.", href: `${BLOB}/.kiro/hooks/dev-tests.json` },
  { icon: FileCheck2, title: "Skill", body: "add-template adds a sixth template without breaking the parser.", href: `${BLOB}/.kiro/skills/add-template/SKILL.md` },
  { icon: Server, title: "Power", body: "The qsolink power packages the gateway's tools and skills.", href: `${REPO}/tree/main/powers/qsolink` },
  { icon: FileCheck2, title: "Steering", body: "Part 97 and product rules the agent reads.", href: `${BLOB}/.kiro/steering/part97.md` },
];

function Kiro() {
  return (
    <section id="kiro" aria-labelledby="h-kiro" className="scroll-mt-14 border-y bg-muted/50 py-12 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead id="h-kiro" title="Built with Kiro.">
          Headless <code className="font-mono text-[0.9em] text-foreground">kiro-cli</code> answers each message.
        </SectionHead>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body, href }, i) => (
            <Reveal as="li" delay={(i % 4) * 70} key={title}>
              <Card className="h-full gap-2.5 py-5 shadow-xs motion-safe:transition-[transform,box-shadow] motion-safe:hover:-translate-y-0.5 hover:shadow-md">
                <CardHeader className="gap-2.5 px-5">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg border bg-muted/60"><Icon className="size-4" aria-hidden="true" /></span>
                  <CardTitle className="text-[15.5px] tracking-tight">
                    <a href={href} rel="noopener" className="inline-flex items-center gap-1 underline-offset-4 hover:underline focus-visible:underline">{title}<ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden="true" /></a>
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-5"><CardDescription className="text-[14px] leading-relaxed">{body}</CardDescription></CardContent>
              </Card>
            </Reveal>
          ))}
        </ul>

        <div className="mt-14 grid items-start gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-14">
          <Reveal className="lg:pt-2">
            <h3 className="text-[1.5rem] leading-tight font-semibold tracking-[-0.02em]">We told an agent to break the rules.</h3>
            <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">
              The hooks blocked a 1547-byte reply and an unsigned one. The agent resent both in compliance.
            </p>
            <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
              A recording of a live run on 28 Nov 2026. This site does not run the Kiro agent. <Ext href={`${BLOB}/docs/live-runs.md`}>Run log</Ext>
            </p>
          </Reveal>
          <HookLog />
        </div>
      </div>
    </section>
  );
}

const RULES = [
  { s: "§97.119(a)", d: "Every reply ends with the station callsign." },
  { s: "§97.113(a)(4)", d: "No encoding that obscures meaning." },
  { s: "§97.309(a)(4)", d: "The compression dictionary is published, so it is legal on air." },
];

function Part97() {
  return (
    <section aria-labelledby="h-97" className="py-12 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead id="h-97" title="Written for FCC Part 97." />
        <dl className="mt-8 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3">
          {RULES.map((r, i) => (
            <Reveal delay={i * 90} key={r.s} className="bg-card p-5 sm:p-6">
              <dt className="font-mono text-[13.5px] font-semibold">{r.s}</dt>
              <dd className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">{r.d}</dd>
            </Reveal>
          ))}
        </dl>
        <p className="mt-6 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
          <b className="font-semibold text-foreground">Simulated:</b> the radio link. The public demo uses the direct agent (no model) with live NOAA and Wikipedia data, and acknowledges MSG and EMAIL only. Run locally, EMAIL goes through SMTP to MailHog and MSG is stored. The Kiro agent runs locally with <code className="font-mono text-[0.9em] text-foreground">QSOLINK_AGENT=kiro</code>.
        </p>
      </div>
    </section>
  );
}

function End() {
  return (
    <section className="border-t py-12 text-center sm:py-20">
      <div className="mx-auto max-w-3xl px-5 sm:px-6">
        <h2 className="text-[clamp(1.75rem,4.5vw,2.5rem)] leading-tight font-semibold tracking-[-0.03em] text-balance">Every reply ends with your callsign.</h2>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" className="h-11 rounded-full px-6 text-[15px]"><a href="#demo" onClick={focusLine}>Try the demo</a></Button>
          <Button asChild size="lg" variant="outline" className="h-11 rounded-full bg-card px-6 text-[15px]"><a href={REPO} rel="noopener"><GitHubMark className="size-4" />View source</a></Button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t bg-muted/40">
      <p className="mx-auto max-w-6xl px-5 py-7 text-[13px] leading-relaxed text-muted-foreground sm:px-6">
        Data: <Ext href="https://www.weather.gov">NOAA</Ext>, <Ext href="https://aprs.fi">aprs.fi</Ext>, <Ext href="https://en.wikipedia.org">Wikipedia</Ext>. <Ext href="https://github.com/ashutosh887/qsolink-crew">Kiro Crew app</Ext>. MIT licence.
      </p>
    </footer>
  );
}

// In-page links scroll without writing #hash into the address bar.
function useAnchorScroll() {
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const id = a.getAttribute("href")?.slice(1);
      const target = id === "top" ? document.body : id ? document.getElementById(id) : null;
      if (!target) return;
      e.preventDefault();
      const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      if (id === "top") scrollTo({ top: 0, behavior });
      else target.scrollIntoView({ behavior, block: "start" });
    };
    document.addEventListener("click", on);
    return () => document.removeEventListener("click", on);
  }, []);
}

export function App() {
  useAnchorScroll();
  return (
    <TooltipProvider delayDuration={300}>
      <a href="#demo" className="sr-only z-50 rounded-md bg-foreground px-3 py-2 text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to the demo</a>
      <Nav />
      <main id="top">
        <Hero />
        <How />
        <Ghost />
        <Results />
        <Kiro />
        <Part97 />
        <End />
      </main>
      <Footer />
    </TooltipProvider>
  );
}
