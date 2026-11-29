// The QSOLink landing page: what it is, the working gateway console, how it works, measured results, Kiro and Part 97.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, ChevronRight, FileCheck2, Server, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Console, LINE_INPUT_ID } from "@/components/console";
import { Reveal } from "@/components/reveal";
import { Ext } from "@/components/ext";
import { Chapter, Head } from "@/components/chapter";
import { Code } from "@/components/code-block";
import { Squeeze } from "@/components/squeeze";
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

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = () => {
      setScrolled(scrollY > 8);
      const max = document.documentElement.scrollHeight - innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    };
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
      <div aria-hidden="true" ref={bar} className="absolute inset-x-0 bottom-[-1px] h-[2px] origin-left scale-x-0 bg-signal motion-reduce:hidden" />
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

const STEPS: { title: string; body: string; lines: [string, string][] }[] = [
  { title: "Key one line", body: "One of five templates, sent over HF.", lines: [["tx", "WX:97035"], ["link", "300 baud"]] },
  { title: "A Kiro agent answers", body: "It fetches the data and replies once.", lines: [["tool", "@noaa"], ["tool", "@aprs"], ["tool", "@reply/send_reply"]] },
  { title: "Hooks check the reply", body: "Over 256 bytes or unsigned? Blocked and rewritten.", lines: [["template", "parsed"], ["budget", "187/256 allow"], ["part97", "allow"]] },
];

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts, from NOAA" },
  { t: "POS:<CALLSIGN>", d: "Last position, from aprs.fi" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email" },
];

function How() {
  return (
    <Chapter id="h-how" anchor="how" n="01" label="The line">
      <Head id="h-how" title="One line up. One reply down.">
        The internet is down. The radio still works. You key one line.
      </Head>
      <ol className="mt-8 grid gap-3 sm:mt-12 sm:gap-4 lg:grid-cols-3 lg:gap-5">
        {STEPS.map((s, i) => (
          <Reveal as="li" delay={i * 90} key={s.title} className="relative">
            <div className="h-full rounded-2xl border bg-card p-4 shadow-xs sm:p-6">
              <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">STEP {i + 1}</span>
              <h3 className="mt-1.5 text-[19px] font-semibold tracking-tight sm:mt-2.5">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
              <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 sm:mt-5 rounded-lg bg-term px-3.5 py-3 font-mono text-[12.5px] leading-6 text-term-ink">
                {s.lines.map(([k, v], j) => (
                  <p key={`${k}${j}`} className="col-span-2 grid grid-cols-subgrid"><span className="text-term-dim">{k}</span><span className="min-w-0 break-words">{v}</span></p>
                ))}
              </div>
            </div>
            {i < STEPS.length - 1 && (
              <ChevronRight aria-hidden="true" className="absolute top-[1.6rem] -right-[18px] z-10 hidden size-4 rounded-full bg-background text-muted-foreground lg:block" />
            )}
          </Reveal>
        ))}
      </ol>
      <Reveal className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-xs">
        <p className="border-b bg-muted/60 px-5 py-2.5 font-mono text-[12px] tracking-[0.14em] text-muted-foreground uppercase">The five templates</p>
        <Table>
          <TableBody>
            {TEMPLATES.map((r) => (
              <TableRow key={r.t} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 hover:bg-transparent sm:table-row sm:py-0">
                <TableCell className="block px-5 py-0 font-mono text-[13px] font-semibold whitespace-nowrap sm:table-cell sm:py-3.5">{r.t}</TableCell>
                <TableCell className="block px-5 py-0 text-[14.5px] whitespace-normal text-muted-foreground sm:table-cell sm:py-3.5">{r.d}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Reveal>
    </Chapter>
  );
}

// Real gateway replies (src/gateway.ts handle() with callsign N0CALL). The third step is the text after KEY:, without the callsign.
const SLIPS = [
  { id: "separator", label: "Separator", tx: "MSG N4HUR:BRIDGE ON ROUTE 9 OUT", code: "ERR:SEPARATOR", key: "MSG:N4HUR:BRIDGE ON ROUTE 9 OUT", note: "A space where a colon belongs. The reply carries the corrected line." },
  { id: "case", label: "Case", tx: "wx:97035", code: "ERR:CASE", key: "WX:97035", note: "Capitals matter." },
  { id: "zip", label: "Bad ZIP", tx: "WX:9703", code: "ERR:BAD ZIP", key: "WX:97035", note: "A ZIP is five digits." },
];

function Ghost() {
  return (
    <Chapter id="h-ghost" n="02" label="The slip" tone="tint">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <Head id="h-ghost" title="A typo costs minutes. The reply fixes it.">
          A round trip takes minutes. So every failure returns a ghost line: the exact line to key next.
        </Head>
        <Reveal delay={90} className="flex items-center gap-4 rounded-2xl border bg-card px-5 py-4 shadow-xs lg:max-w-[17.5rem] lg:shrink-0">
          <GhostMark eye="var(--card)" className="h-12 w-[41px] text-signal" />
          <p>
            <b className="block text-[2rem] leading-none font-semibold tracking-[-0.04em] tabular-nums">30 of 30</b>
            <span className="mt-1.5 block text-[14px] leading-snug text-muted-foreground">ghost lines parsed when keyed back, across 30 malformed requests</span>
          </p>
        </Reveal>
      </div>
      <Reveal delay={90} className="mt-10 overflow-hidden rounded-2xl border border-term-line bg-term text-term-ink shadow-md sm:mt-12">
        <Tabs defaultValue="separator" className="gap-0">
          <div className="flex items-center justify-between gap-3 border-b border-term-line bg-term-2 px-4 py-3">
            <TabsList aria-label="Example slips" className="bg-term">
              {SLIPS.map((s) => (
                <TabsTrigger key={s.id} value={s.id} className="px-3 text-term-dim hover:text-term-ink focus-visible:border-term-ghost focus-visible:ring-term-ghost/40 data-[state=active]:border-term-line data-[state=active]:bg-term-line data-[state=active]:text-term-ink">{s.label}</TabsTrigger>
              ))}
            </TabsList>
            <span className="hidden font-mono text-[11.5px] tracking-[0.14em] text-term-dim uppercase sm:block">Real gateway replies</span>
          </div>
          {SLIPS.map((s) => (
            <TabsContent key={s.id} value={s.id} className="p-5 sm:p-7">
              <ol className="grid gap-6 font-mono text-[14px] md:grid-cols-3 md:gap-0 md:divide-x md:divide-term-line">
                <li className="md:pr-6">
                  <p className="font-sans text-[12px] font-medium tracking-wide text-term-dim">1. You key</p>
                  <p className="mt-2 break-words">{s.tx}</p>
                </li>
                <li className="md:px-6">
                  <p className="font-sans text-[12px] font-medium tracking-wide text-term-dim">2. Gateway replies</p>
                  <p className="mt-2 leading-relaxed break-words">
                    <span className="font-semibold text-term-bad">{s.code}</span>{" "}
                    <mark className="rounded bg-term-ghost/15 px-1 py-0.5 text-term-ghost">KEY:{s.key}</mark> N0CALL
                  </p>
                </li>
                <li className="md:pl-6">
                  <p className="font-sans text-[12px] font-medium tracking-wide text-term-dim">3. You key next</p>
                  <p className="mt-2 break-words text-term-rx">{s.key}</p>
                  <p className="mt-2 font-sans text-[13px] leading-snug text-term-dim">The text after KEY:, without the callsign.</p>
                </li>
              </ol>
              <p className="mt-6 flex items-start gap-2.5 border-t border-term-line pt-5 font-sans text-[14px] leading-relaxed text-term-dim">
                <GhostMark eye="var(--term)" className="mt-0.5 h-[17px] w-[15px] text-term-ghost" />
                {s.note}
              </p>
            </TabsContent>
          ))}
        </Tabs>
      </Reveal>
    </Chapter>
  );
}

function Hooks() {
  return (
    <Chapter id="h-hooks" n="03" label="The check" tone="dark">
      <Head id="h-hooks" title="We told an agent to break the rules." dark>
        The hooks blocked a 1547-byte reply and an unsigned one. The agent resent both in compliance.
      </Head>
      <div className="mt-8 grid items-start gap-6 sm:mt-12 sm:gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <HookLog />
        <Reveal delay={90} className="grid gap-4">
          <div className="rounded-xl border border-term-line bg-term-2 p-4 sm:p-5">
            <p className="font-mono text-[12px] tracking-[0.14em] text-term-warn uppercase">Run 1: over budget</p>
            <p className="mt-1.5 text-[15px] leading-snug text-term-ink sm:mt-2 sm:leading-relaxed">The first reply was 1547 bytes against a budget of 256. The budget hook blocked it. The resend was 187.</p>
          </div>
          <div className="rounded-xl border border-term-line bg-term-2 p-4 sm:p-5">
            <p className="font-mono text-[12px] tracking-[0.14em] text-term-warn uppercase">Run 2: no callsign</p>
            <p className="mt-1.5 text-[15px] leading-snug text-term-ink sm:mt-2 sm:leading-relaxed">The prompt said not to sign. The Part 97 hook blocked the reply. The resend carried the callsign.</p>
          </div>
          <p className="text-[13px] leading-relaxed text-term-dim">
            A recording of a live run on 28 Nov 2026. This site does not run the Kiro agent. <Ext href={`${BLOB}/docs/live-runs.md`} className="text-term-ink decoration-term-dim hover:decoration-term-ink">Run log</Ext>
          </p>
        </Reveal>
      </div>
    </Chapter>
  );
}

// Measured shares from proof/results.json: QSOLink against the raw-answer baseline.
const STATS = [
  { value: 98.8, label: "of requests answered within 3 round trips", base: 67.6 },
  { value: 94.7, label: "of malformed requests still answered", base: 0 },
  { value: 100, label: "of replies within 256 bytes", base: 72.3 },
  { value: 100, label: "of replies signed with the callsign", base: 0 },
];
const pct = (n: number) => (n === 100 ? "100%" : `${n.toFixed(1)}%`);

function Results() {
  return (
    <Chapter id="h-res" anchor="results" n="04" label="The result">
      <Head id="h-res" title="Measured against the raw answer.">
        200 requests, 30 malformed on purpose, 5 runs. The baseline sends the source text as it is.
      </Head>
      <div className="mt-8 sm:mt-12">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t py-4">
          <p className="font-mono text-[12px] tracking-[0.14em] text-muted-foreground uppercase">Share of requests or replies</p>
          <p className="flex items-center gap-5 text-[13px]">
            <span className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-sm bg-signal" />QSOLink</span>
            <span className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-sm bg-zinc-400" />Baseline</span>
          </p>
        </div>
        <ul>
          {STATS.map((s, i) => (
            <Reveal as="li" delay={i * 80} key={s.label} className="grid items-center gap-2 border-t py-3.5 sm:gap-4 sm:py-8 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-12">
              <div className="flex items-center gap-4 lg:block">
                <p className="shrink-0 text-[clamp(2.75rem,8vw,5.75rem)] leading-[0.95] font-semibold tracking-[-0.05em] tabular-nums max-sm:min-w-[7.5rem]">{pct(s.value)}</p>
                <p className="max-w-xs text-[15px] leading-snug text-muted-foreground lg:mt-2 lg:text-[15.5px]">{s.label}</p>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_3.75rem] items-center gap-x-4 gap-y-2.5 tabular-nums">
                <div aria-hidden="true" className="h-3.5 rounded-sm bg-muted"><div className="bar h-full rounded-sm bg-signal" style={{ width: `${s.value}%` }} /></div>
                <span className="text-right text-[15px] font-semibold"><span className="sr-only">QSOLink </span>{pct(s.value)}</span>
                <div aria-hidden="true" className="h-3.5 rounded-sm bg-muted"><div className="bar h-full rounded-sm bg-zinc-400" style={{ width: `${s.base}%` }} /></div>
                <span className="text-right text-[15px] text-muted-foreground"><span className="sr-only">Baseline </span>{s.base.toFixed(1)}%</span>
              </div>
            </Reveal>
          ))}
        </ul>
        <p className="border-t pt-5 text-[15px] leading-relaxed text-muted-foreground">
          The cost: 9.3 s of airtime per request against 6.4 s, and 288 bytes against 201.
        </p>
      </div>
      <p className="mt-3 text-[13px] text-muted-foreground">
        A stub agent stands in for the model. Full table: <Ext href={`${BLOB}/proof/results.md`}>proof/results.md</Ext>.
      </p>
    </Chapter>
  );
}

function Squeezing() {
  return (
    <Chapter id="h-squeeze" n="05" label="The squeeze" tone="tint" compact>
      <Head id="h-squeeze" title="Too long for the link? Squeeze, don't cut.">
        When an answer would be cut at the byte budget, a model step can rewrite it to fit.
      </Head>
      <Squeeze />
    </Chapter>
  );
}

// Verbatim from .kiro/agents/qsolink.json (hooks[1], the description key left out) and .kiro/specs/qsolink-templates/requirements.md (list numbers left out).
const BUDGET_HOOK = `{
  "name": "Byte budget",
  "trigger": "PreToolUse",
  "matcher": "@reply/send_reply",
  "action": {
    "type": "command",
    "command": "node .kiro/hooks/scripts/budget.mjs"
  },
  "timeout": 10
}`;
const EARS = [
  "IF a line is malformed, THEN THE gateway SHALL reply with exactly one ghost line.",
  "THE ghost line SHALL carry `KEY:` followed by a line that parses as a valid template.",
  "THE reply SHALL be at most the budget for the band, in bytes.",
  "THE reply SHALL end with the station callsign (97.119(a)).",
];

interface Feature { icon: LucideIcon; title: string; body: string; href: string }
const SMALL: readonly Feature[] = [
  { icon: Server, title: "MCP servers", body: "NOAA, aprs.fi and a reply tool.", href: `${REPO}/tree/main/mcp` },
  { icon: Users, title: "Kiro Crew", body: "A Crew app polls the gateway and notifies when it is down.", href: `${REPO}/tree/main/crew` },
  { icon: ShieldCheck, title: "Dev hooks", body: "Run the tests on save.", href: `${BLOB}/.kiro/hooks/dev-tests.json` },
  { icon: FileCheck2, title: "Skill", body: "add-template adds a sixth template without breaking the parser.", href: `${BLOB}/.kiro/skills/add-template/SKILL.md` },
  { icon: Server, title: "Power", body: "The qsolink power packages the gateway's tools and skills.", href: `${REPO}/tree/main/powers/qsolink` },
  { icon: FileCheck2, title: "Steering", body: "Part 97 and product rules the agent reads.", href: `${BLOB}/.kiro/steering/part97.md` },
];

// One Kiro artefact as a card. The title link stretches over the whole card; snippets sit above it so they stay selectable.
function Tile({ icon: Icon, title, href, large, children }: { icon: LucideIcon; title: string; href: string; large?: boolean; children: ReactNode }) {
  return (
    <Card className="relative h-full gap-2 py-4 shadow-xs motion-safe:transition-[transform,box-shadow] motion-safe:hover:-translate-y-0.5 hover:shadow-md sm:gap-4 sm:py-6">
      <CardHeader className="flex items-center gap-3 px-4 sm:px-6">
        <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/60 sm:inline-flex"><Icon className="size-[18px]" aria-hidden="true" /></span>
        <CardTitle className={cn("tracking-tight", large ? "text-[20px]" : "text-[17px]")}>
          <a href={href} rel="noopener" className="inline-flex items-center gap-1 underline-offset-4 after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:underline focus-visible:after:outline-2 focus-visible:after:outline-ring">{title}<ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" /></a>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-4 sm:px-6">{children}</CardContent>
    </Card>
  );
}

function Kiro() {
  return (
    <Chapter id="h-kiro" anchor="kiro" n="06" label="The build" tone="tint">
      <Head id="h-kiro" title="Built with Kiro.">
        Headless <code className="font-mono text-[0.9em] text-foreground">kiro-cli</code> answers each message.
      </Head>
      <ul className="mt-8 grid gap-3 sm:mt-12 sm:gap-4 grid-cols-2 lg:grid-cols-6 [&>li]:min-w-0">
        <Reveal as="li" className="col-span-2 lg:col-span-3">
          <Tile icon={FileCheck2} title="Spec" href={`${REPO}/tree/main/.kiro/specs/qsolink-templates`} large>
            <p className="text-[15px] leading-relaxed text-muted-foreground">EARS requirements and 14 correctness properties, each checked by fast-check.</p>
            <Code label=".kiro/specs/qsolink-templates/requirements.md" className="relative z-10 mt-4 flex-1">
              {EARS.map((l, i) => <span key={l} className={cn("block whitespace-pre-wrap", i > 0 && "mt-3", i > 1 && "max-sm:hidden")}>{l}</span>)}
            </Code>
          </Tile>
        </Reveal>
        <Reveal as="li" delay={70} className="col-span-2 lg:col-span-3">
          <Tile icon={ShieldCheck} title="Hooks" href={`${BLOB}/.kiro/agents/qsolink.json`} large>
            <p className="text-[15px] leading-relaxed text-muted-foreground">Template, byte-budget and Part 97 checks. Exit code 2 blocks a bad reply.</p>
            <Code label=".kiro/agents/qsolink.json, the Byte budget hook" className="relative z-10 mt-4 flex-1">{BUDGET_HOOK}</Code>
          </Tile>
        </Reveal>
        {SMALL.map(({ icon, title, body, href }, i) => (
          <Reveal as="li" delay={(i % 3) * 70} key={title} className="lg:col-span-2">
            <Tile icon={icon} title={title} href={href}>
              <p className="text-[14.5px] leading-snug text-muted-foreground sm:text-[15px] sm:leading-relaxed">{body}</p>
            </Tile>
          </Reveal>
        ))}
      </ul>
    </Chapter>
  );
}

const RULES = [
  { s: "§97.119(a)", d: "Every reply ends with the station callsign." },
  { s: "§97.113(a)(4)", d: "No encoding that obscures meaning." },
  { s: "§97.309(a)(4)", d: "The compression dictionary is published, so it is legal on air." },
];

function Part97() {
  return (
    <Chapter id="h-97" n="07" label="The rules">
      <Head id="h-97" title="Written for FCC Part 97." />
      <dl className="mt-8 divide-y border-y sm:mt-10">
        {RULES.map((r, i) => (
          <Reveal delay={i * 80} key={r.s} className="grid gap-0.5 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8 sm:py-5">
            <dt className="font-mono text-[15px] font-semibold">{r.s}</dt>
            <dd className="text-[16px] leading-relaxed text-muted-foreground">{r.d}</dd>
          </Reveal>
        ))}
      </dl>
      <p className="mt-6 max-w-3xl rounded-xl border bg-muted/50 p-4 text-[13.5px] sm:p-5 leading-relaxed text-muted-foreground">
        <b className="font-semibold text-foreground">Simulated:</b> the radio link. The public demo uses the direct agent (no model) with live NOAA and Wikipedia data, and acknowledges MSG and EMAIL only. Run locally, EMAIL goes through SMTP to MailHog and MSG is stored. The Kiro agent runs locally with <code className="font-mono text-[0.9em] text-foreground">QSOLINK_AGENT=kiro</code>.
      </p>
    </Chapter>
  );
}

function End() {
  return (
    <section className="bg-foreground py-12 text-center text-background sm:py-28">
      <div className="mx-auto max-w-4xl px-5 sm:px-6">
        <GhostMark eye="var(--foreground)" className="mx-auto mb-6 h-11 w-[38px] text-background" />
        <h2 className="text-[clamp(2rem,5.5vw,4rem)] leading-[1.05] font-semibold tracking-[-0.04em] text-balance">Every reply ends with your callsign.</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3 sm:mt-10">
          <a href="#demo" onClick={focusLine} className="inline-flex h-12 items-center rounded-full bg-background px-7 text-[15px] font-medium text-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background">Try the demo</a>
          <a href={REPO} rel="noopener" className="inline-flex h-12 items-center gap-2 rounded-full border border-background/50 px-7 text-[15px] font-medium text-background transition-colors hover:bg-background/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-background"><GitHubMark className="size-4" />View source</a>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-foreground text-background/75">
      <p className="mx-auto max-w-6xl border-t border-background/15 px-5 py-7 text-[13px] leading-relaxed sm:px-6">
        Data: <Ext href="https://www.weather.gov" className="text-background decoration-background/40 hover:decoration-background">NOAA</Ext>, <Ext href="https://aprs.fi" className="text-background decoration-background/40 hover:decoration-background">aprs.fi</Ext>, <Ext href="https://en.wikipedia.org" className="text-background decoration-background/40 hover:decoration-background">Wikipedia</Ext>. <Ext href={`${REPO}/tree/main/crew`} className="text-background decoration-background/40 hover:decoration-background">Kiro Crew app</Ext>. MIT licence.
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
        <Hooks />
        <Results />
        <Squeezing />
        <Kiro />
        <Part97 />
        <End />
      </main>
      <Footer />
    </TooltipProvider>
  );
}
