// How it works: the line, the ghost line, the hooks red-team replay, the squeeze and Part 97.
import { ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Reveal } from "@/components/reveal";
import { Ext } from "@/components/ext";
import { Chapter, Head } from "@/components/chapter";
import { Squeeze } from "@/components/squeeze";
import { GhostMark } from "@/components/ghost-mark";
import { HookLog } from "@/components/hook-log";
import { PageHead, BLOB } from "@/components/layout";

const STEPS: { title: string; body: string; lines: [string, string][] }[] = [
  { title: "Key one line", body: "You send one of five templates over HF.", lines: [["tx", "WX:97035"], ["link", "300 baud"]] },
  { title: "A Kiro agent answers", body: "It fetches the data and sends one reply.", lines: [["tool", "@noaa"], ["tool", "@aprs"], ["tool", "@reply/send_reply"]] },
  { title: "Hooks check the reply", body: "A reply over 256 bytes or without a callsign is blocked, and the agent resends it.", lines: [["template", "parsed"], ["budget", "187/256 allow"], ["part97", "allow"]] },
];

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts, from NOAA" },
  { t: "POS:<CALLSIGN>", d: "Last position, from aprs.fi" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email" },
];

function Steps() {
  return (
    <Chapter id="h-how" anchor="how">
      <Head id="h-how" title="Three steps" />
      <ol className="mt-8 grid gap-3 sm:gap-4 lg:grid-cols-3 lg:gap-5">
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
        <p className="border-b bg-muted/60 px-5 py-2.5 font-mono text-[12px] tracking-[0.14em] text-muted-foreground uppercase">The five line templates</p>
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
  { id: "separator", label: "Separator", tx: "MSG N4HUR:BRIDGE ON ROUTE 9 OUT", code: "ERR:SEPARATOR", key: "MSG:N4HUR:BRIDGE ON ROUTE 9 OUT", note: "A space sits where a colon belongs. The reply carries the corrected line." },
  { id: "case", label: "Case", tx: "wx:97035", code: "ERR:CASE", key: "WX:97035", note: "The template name must be upper case." },
  { id: "zip", label: "Bad ZIP", tx: "WX:9703", code: "ERR:BAD ZIP", key: "WX:97035", note: "A ZIP has five digits. The reply gives the example line for the template." },
];

function Ghost() {
  return (
    <Chapter id="h-ghost" tone="tint">
      <Head id="h-ghost" title="A typo costs minutes. The reply fixes it.">
        A round trip takes minutes, so a failed line returns a ghost line: the exact line to key next. In the proof set, all 30 ghost lines from 30 malformed requests parsed when keyed back.
      </Head>
      <Reveal delay={90} className="mt-8 overflow-hidden rounded-2xl border border-term-line bg-term text-term-ink shadow-md sm:mt-10">
        <Tabs defaultValue="separator" className="gap-0">
          <div className="flex items-center justify-between gap-3 border-b border-term-line bg-term-2 px-4 py-3">
            <TabsList aria-label="Example slips" className="bg-term">
              {SLIPS.map((s) => (
                <TabsTrigger key={s.id} value={s.id} className="px-3 text-term-dim hover:text-term-ink focus-visible:border-term-ghost focus-visible:ring-term-ghost/40 data-[state=active]:border-term-line data-[state=active]:bg-term-line data-[state=active]:text-term-ink">{s.label}</TabsTrigger>
              ))}
            </TabsList>
            <span className="hidden font-mono text-[11.5px] tracking-[0.14em] text-term-dim uppercase sm:block">Gateway replies</span>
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
                  <p className="font-sans text-[12px] font-medium tracking-wide text-term-dim">3. You key the text after KEY:</p>
                  <p className="mt-2 break-words text-term-rx">{s.key}</p>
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
    <Chapter id="h-hooks" tone="dark">
      <Head id="h-hooks" title="We told an agent to break the rules." dark>
        We prompted a test agent to ignore the byte budget and the callsign rule. The hooks blocked a 1547-byte reply and an unsigned reply, and the agent resent both.
      </Head>
      <div className="mt-8 grid items-start gap-6 sm:mt-10 sm:gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <HookLog />
        <Reveal delay={90} className="grid gap-4">
          <div className="rounded-xl border border-term-line bg-term-2 p-4 sm:p-5">
            <p className="font-mono text-[12px] tracking-[0.14em] text-term-warn uppercase">Run 1: over budget</p>
            <p className="mt-1.5 text-[15px] leading-snug text-term-ink sm:mt-2 sm:leading-relaxed">The first reply was 1547 bytes against a budget of 256. The budget hook blocked it. The resend was 187 bytes.</p>
          </div>
          <div className="rounded-xl border border-term-line bg-term-2 p-4 sm:p-5">
            <p className="font-mono text-[12px] tracking-[0.14em] text-term-warn uppercase">Run 2: no callsign</p>
            <p className="mt-1.5 text-[15px] leading-snug text-term-ink sm:mt-2 sm:leading-relaxed">The prompt said not to sign. The Part 97 hook blocked the 138-byte reply, and the resend carried the callsign.</p>
          </div>
          <p className="text-[13px] leading-relaxed text-term-dim">
            Recorded from live kiro-cli runs on 28 Nov 2026. This site does not run the Kiro agent. <Ext href={`${BLOB}/docs/live-runs.md`} className="text-term-ink decoration-term-dim hover:decoration-term-ink">Run log</Ext>
          </p>
        </Reveal>
      </div>
    </Chapter>
  );
}

function Squeezing() {
  return (
    <Chapter id="h-squeeze" tone="tint" compact>
      <Head id="h-squeeze" title="Too long? Rewrite it to fit.">
        When an answer would be cut at the byte budget, an optional model step can rewrite it to fit.
      </Head>
      <Squeeze />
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
    <Chapter id="h-97">
      <Head id="h-97" title="Written for FCC Part 97" />
      <dl className="mt-8 divide-y border-y sm:mt-10">
        {RULES.map((r, i) => (
          <Reveal delay={i * 80} key={r.s} className="grid gap-0.5 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8 sm:py-5">
            <dt className="font-mono text-[15px] font-semibold">{r.s}</dt>
            <dd className="text-[16px] leading-relaxed text-muted-foreground">{r.d}</dd>
          </Reveal>
        ))}
      </dl>
      <p className="mt-6 max-w-3xl rounded-xl border bg-muted/50 p-4 text-[13.5px] sm:p-5 leading-relaxed text-muted-foreground">
        <b className="font-semibold text-foreground">Simulated:</b> the radio link. The public demo uses the direct agent, with no model, and live NOAA and Wikipedia data. It acknowledges MSG and EMAIL only. Run locally, EMAIL goes through SMTP to MailHog and MSG is stored. The Kiro agent runs locally with <code className="font-mono text-[0.9em] text-foreground">QSOLINK_AGENT=kiro</code>.
      </p>
    </Chapter>
  );
}

export function HowPage() {
  return (
    <>
      <PageHead eyebrow="How it works" title="One line up. One reply down.">The internet is down and the radio still works. You key one line. A Kiro agent on the internet side answers it once, and hooks check the reply before it airs.</PageHead>
      <Steps />
      <Ghost />
      <Hooks />
      <Squeezing />
      <Part97 />
    </>
  );
}
