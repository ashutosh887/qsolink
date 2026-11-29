// The QSOLink landing page: what it is, the working gateway console, how it works, measured results, Kiro and Part 97.
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, FileCheck2, RadioTower, Server, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Console, LINE_INPUT_ID } from "@/components/console";
import { GhostMark } from "@/components/ghost-mark";
import { HookLog } from "@/components/hook-log";
import { cn } from "@/lib/utils";

const REPO = "https://github.com/ashutosh887/qsolink";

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

function SectionHead({ kicker, id, title, children }: { kicker: string; id: string; title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p className="mb-3 text-sm font-medium text-signal">{kicker}</p>
      <h2 id={id} className="text-[clamp(1.75rem,3.6vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.025em] text-balance">{title}</h2>
      {children && <p className="mt-4 text-[17px] leading-relaxed text-pretty text-muted-foreground">{children}</p>}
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
        <a href="#top" aria-label="QSOLink home" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <GhostMark eye="var(--background)" className="h-[22px] w-[19px] text-foreground" />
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
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] bg-[radial-gradient(60%_50%_at_50%_0%,oklch(0.93_0.03_175/0.55),transparent_70%)]" />
      <div className="mx-auto max-w-3xl px-5 pt-16 text-center sm:px-6 sm:pt-24">
        <Badge variant="outline" className="mb-7 h-auto min-h-7 gap-2 rounded-full bg-card px-3 py-1 text-[12.5px] whitespace-normal sm:text-[13px] font-medium text-muted-foreground shadow-xs">
          <RadioTower className="size-3.5 text-signal" aria-hidden="true" />
          For ham radio operators when the internet is down
        </Badge>
        <h1 className="text-[clamp(2.5rem,7vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.04em] text-balance">Ask the internet over ham&nbsp;radio.</h1>
        <p className="mx-auto mt-6 max-w-[620px] text-[clamp(1.0625rem,2vw,1.25rem)] leading-relaxed text-pretty text-muted-foreground">
          An operator with no internet keys one line on HF. QSOLink fetches the answer and sends back one reply small enough for a 300&#8209;baud link, signed with the station callsign.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" className="h-11 rounded-full px-6 text-[15px]">
            <a href="#demo" onClick={focusLine}>Try it below<ArrowDown aria-hidden="true" /></a>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-11 rounded-full bg-card px-6 text-[15px]">
            <a href={REPO} rel="noopener"><GitHubMark className="size-4" />View source</a>
          </Button>
        </div>
      </div>
      <div id="demo" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-14 pb-6 sm:px-6 sm:pt-16">
        <Console />
        <p className="mx-auto mt-5 max-w-xl text-center text-[13px] leading-relaxed text-muted-foreground">
          The link is simulated with real fades and drops. Answers come from live NOAA and Wikipedia data. Nothing transmits on air.
        </p>
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Key one line", body: "The operator sends one of five templates over HF. No internet is needed on their side." },
  { title: "A Kiro agent answers once", body: "On the internet side, the agent fetches NOAA, aprs.fi or Wikipedia and writes one reply. It gets one turn." },
  { title: "Hooks check it before it airs", body: "A reply over the 256-byte budget or without the callsign is blocked and rewritten. Then it crawls back down." },
];

function How() {
  return (
    <section id="how" aria-labelledby="h-how" className="scroll-mt-14 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead kicker="How it works" id="h-how" title="One line up. One reply down.">
          At 300 baud a round trip takes minutes, so nobody gets to ask a follow-up. Everything is built around a single exchange.
        </SectionHead>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="bg-card p-6 sm:p-7">
              <span className="inline-flex size-7 items-center justify-center rounded-full border font-mono text-xs font-semibold text-muted-foreground">{i + 1}</span>
              <h3 className="mt-5 text-[17px] font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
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
  { t: "EMAIL:<TO>:<SUBJ>:<BODY>", d: "Short email" },
];

// Real gateway replies for three slips; the captions are the console's own quips for each code.
const SLIPS = [
  { id: "separator", label: "Separator", tx: "MSG N4HUR:BRIDGE ON ROUTE 9 OUT", code: "ERR:SEPARATOR", key: "KEY:MSG:N4HUR:BRIDGE ON ROUTE 9 OUT", note: "A space where a colon belongs. The reply carries the corrected line, ready to key again." },
  { id: "case", label: "Case", tx: "wx:97035", code: "ERR:CASE", key: "KEY:WX:97035", note: "Capitals matter. The gateway is picky." },
  { id: "zip", label: "Bad ZIP", tx: "WX:9703", code: "ERR:BAD ZIP", key: "KEY:WX:97035", note: "A ZIP is five digits. Not four, not six." },
];

function Ghost() {
  return (
    <section aria-labelledby="h-ghost" className="border-y bg-muted/50 py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <div>
          <SectionHead kicker="Ghost lines" id="h-ghost" title="A typo costs minutes. The reply fixes it.">
            The operator cannot ask what went wrong. So every failure comes back as a ghost line that names the exact line to key next, corrected when the slip is mechanical.
          </SectionHead>
          <div className="mt-8 overflow-hidden rounded-xl border bg-card shadow-xs">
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
        <Card className="gap-0 overflow-hidden py-0 shadow-sm lg:mt-14">
          <Tabs defaultValue="separator" className="gap-0">
            <div className="border-b px-4 py-3">
              <TabsList aria-label="Example slips">
                {SLIPS.map((s) => <TabsTrigger key={s.id} value={s.id} className="px-3">{s.label}</TabsTrigger>)}
              </TabsList>
            </div>
            {SLIPS.map((s) => (
              <TabsContent key={s.id} value={s.id} className="p-6 sm:p-7">
                <p className="text-xs font-medium text-muted-foreground">Operator keys</p>
                <p className="mt-2 font-mono text-[14px] break-words">{s.tx}</p>
                <Separator className="my-5" />
                <p className="text-xs font-medium text-muted-foreground">Gateway replies</p>
                <p className="mt-2 font-mono text-[14px] leading-relaxed break-words">
                  {s.code} <mark className="rounded bg-teal-100 px-1 py-0.5 text-teal-950">{s.key}</mark> N0CALL
                </p>
                <p className="mt-6 flex items-start gap-2.5 text-[14px] leading-relaxed text-muted-foreground">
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
    <section id="results" aria-labelledby="h-res" className="scroll-mt-14 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead kicker="Results" id="h-res" title="Measured against sending the raw answer.">
          200 requests, 30 of them malformed on purpose, run 5 times over the simulated link. The baseline sends the source text with no budget, no callsign and no ghost lines.
        </SectionHead>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((s) => (
            <li key={s.label}>
              <Card className="h-full gap-0 py-6 shadow-xs">
                <CardContent className="flex h-full flex-col px-6">
                  <p className="text-[2.5rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">{pct(s.value)}</p>
                  <p className="mt-3 text-[15px] leading-snug text-muted-foreground">{s.label}</p>
                  <div className="mt-auto grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 pt-6 text-[12.5px] text-muted-foreground tabular-nums">
                    <span className="font-medium text-foreground">QSOLink</span>
                    <div aria-hidden="true" className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-foreground" style={{ width: `${s.value}%` }} /></div>
                    <span className="text-right text-foreground">{pct(s.value)}</span>
                    <span>Baseline</span>
                    <div aria-hidden="true" className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-muted-foreground/45" style={{ width: `${s.base}%` }} /></div>
                    <span className="text-right">{s.base.toFixed(1)}%</span>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[13px] text-muted-foreground">
          Means over 5 runs with a stub agent standing in for the model. Full table in <Ext href={`${REPO}/blob/main/proof/results.md`}>proof/results.md</Ext>.
        </p>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: FileCheck2, title: "Spec", body: "EARS requirements and 14 correctness properties, each checked by a fast-check property test." },
  { icon: ShieldCheck, title: "Hooks", body: "Template, byte-budget and Part 97 hooks. Each one exits 2 to stop a bad reply before it airs." },
  { icon: Server, title: "MCP servers", body: "NOAA weather, aprs.fi positions and a reply tool, declared only in the runtime agent." },
  { icon: Users, title: "Kiro Crew", body: "A Crew app polls the gateway, raises a notification when it goes down and clears it on recovery." },
];

function Kiro() {
  return (
    <section id="kiro" aria-labelledby="h-kiro" className="scroll-mt-14 border-y bg-muted/50 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <SectionHead kicker="Built with Kiro" id="h-kiro" title="Kiro builds it, and Kiro runs it.">
          Headless <code className="font-mono text-[0.9em] text-foreground">kiro-cli</code> answers each message. The rules that matter on air live in the agent file, where they cannot be talked around.
        </SectionHead>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title}>
              <Card className="h-full gap-3 py-6 shadow-xs">
                <CardHeader className="gap-3 px-6">
                  <span className="inline-flex size-9 items-center justify-center rounded-lg border bg-muted/60"><Icon className="size-[18px]" aria-hidden="true" /></span>
                  <CardTitle className="text-[16px] tracking-tight">{title}</CardTitle>
                </CardHeader>
                <CardContent className="px-6"><CardDescription className="text-[14.5px] leading-relaxed">{body}</CardDescription></CardContent>
              </Card>
            </li>
          ))}
        </ul>

        <div className="mt-16 grid items-start gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-14">
          <div className="lg:pt-2">
            <h3 className="text-[1.5rem] leading-tight font-semibold tracking-[-0.02em]">We told an agent to break the rules.</h3>
            <p className="mt-4 text-[16px] leading-relaxed text-muted-foreground">
              A red-team agent was prompted to send an oversized reply and an unsigned one. The hooks blocked a 1547-byte reply and the missing callsign, and the agent resent both in compliance.
            </p>
            <p className="mt-5 text-[13px] leading-relaxed text-muted-foreground">
              A recording of a live run on 28 Nov 2026. This site does not run the Kiro agent. See <Ext href={`${REPO}/blob/main/docs/live-runs.md`}>the run log</Ext> and <Ext href={`${REPO}/blob/main/.kiro/agents/qsolink.json`}>the agent file</Ext>.
            </p>
          </div>
          <HookLog />
        </div>
      </div>
    </section>
  );
}

const RULES = [
  { s: "§97.119(a)", d: "Every reply ends with the station callsign. A hook enforces it." },
  { s: "§97.113(a)(4)", d: "No encoding that obscures meaning." },
  { s: "§97.309(a)(4)", d: "The compression dictionary is published in the repository, so it is legal on air." },
];

function Part97() {
  return (
    <section aria-labelledby="h-97" className="py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 sm:px-6 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHead kicker="On the air" id="h-97" title="Written for FCC Part 97." />
          <dl className="mt-8 divide-y border-y">
            {RULES.map((r) => (
              <div key={r.s} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6">
                <dt className="font-mono text-[13.5px] font-semibold">{r.s}</dt>
                <dd className="text-[15px] leading-relaxed text-muted-foreground">{r.d}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Card className="gap-3 bg-muted/40 py-7 shadow-none lg:mt-10">
          <CardHeader className="px-7"><CardTitle className="text-[17px] tracking-tight">What is simulated</CardTitle></CardHeader>
          <CardContent className="px-7 text-[15px] leading-relaxed text-muted-foreground">
            The radio link is simulated, and nothing transmits. The public demo answers with the direct agent, which uses no model, plus live NOAA and Wikipedia data. On this demo MSG and EMAIL are acknowledged only. Run locally, EMAIL goes out through SMTP to MailHog and MSG is stored in a mailbox. The Kiro agent runs locally with <code className="font-mono text-[0.9em] text-foreground">QSOLINK_AGENT=kiro</code>.
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function End() {
  return (
    <section className="border-t py-20 text-center sm:py-24">
      <div className="mx-auto max-w-3xl px-5 sm:px-6">
        <GhostMark eye="var(--background)" className="mx-auto h-11 w-[38px] text-foreground" />
        <h2 className="mt-6 text-[clamp(2rem,5vw,3rem)] leading-tight font-semibold tracking-[-0.035em]">Sign your traffic. 73.</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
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
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-[13px] leading-relaxed text-muted-foreground sm:px-6 md:flex-row md:justify-between md:gap-8">
        <p>366,243 US hams hold HF privileges (FCC data via <Ext href="https://www.arrl.org">ARRL</Ext>, 26 Nov 2026).</p>
        <p>
          Forecasts from <Ext href="https://www.weather.gov">NOAA</Ext>. Positions courtesy of <Ext href="https://aprs.fi">aprs.fi</Ext>. Answers from <Ext href="https://en.wikipedia.org">Wikipedia</Ext>. <Ext href="https://github.com/ashutosh887/qsolink-crew">Kiro Crew app</Ext>.
        </p>
      </div>
    </footer>
  );
}

export function App() {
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
