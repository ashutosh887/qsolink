// How it works: the line, the ghost line, the hooks red-team replay, the squeeze and Part 97.
import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Ext } from "@/components/ext";
import { Chapter, Head } from "@/components/chapter";
import { Squeeze } from "@/components/squeeze";
import { GhostMark } from "@/components/ghost-mark";
import { HookLog } from "@/components/hook-log";
import { PageHead, BLOB } from "@/components/layout";

const STEPS: { title: string; body: string; lines: [string, string][] }[] = [
  { title: "Key one line", body: "You send one of five templates over HF.", lines: [["tx", "WX:97035"], ["link", "300 baud"]] },
  { title: "A Kiro agent answers", body: "It fetches the data and sends one reply.", lines: [["tool", "@noaa"], ["tool", "@aprs"], ["tool", "@reply/send_reply"]] },
  { title: "Hooks check the reply", body: "Hooks block a reply over 256 bytes or without a callsign, and the agent resends it.", lines: [["template", "parsed"], ["budget", "187/256 allow"], ["part97", "allow"]] },
];

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts, from NOAA" },
  { t: "POS:<CALLSIGN>", d: "Last position, from aprs.fi" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email" },
];

const C = ({ children }: { children: ReactNode }) => <code className="font-mono text-[0.9em] text-foreground">{children}</code>;

function Steps() {
  return (
    <Chapter id="h-how" anchor="how">
      <Head id="h-how" title="Three steps" />
      <ol className="mt-8 grid gap-8 lg:grid-cols-3 lg:grid-rows-[auto_auto_1fr_auto] lg:gap-x-5 lg:gap-y-0">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-col border-t pt-5 lg:row-span-4 lg:grid lg:grid-rows-subgrid">
            <span className="text-[13px] font-medium text-muted-foreground tabular-nums">Step {i + 1}</span>
            <h3 className="mt-1.5 text-[19px] font-semibold tracking-tight">{s.title}</h3>
            <p className="mt-1.5 text-[16px] leading-relaxed text-muted-foreground">{s.body}</p>
            <div className="mt-4 grid content-start grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-lg border border-term-line bg-term px-3.5 py-3 font-mono text-[12.5px] leading-6 text-term-ink sm:mt-5">
              {s.lines.map(([k, v], j) => (
                <p key={`${k}${j}`} className="col-span-2 grid grid-cols-subgrid"><span className="text-term-dim">{k}</span><span className="min-w-0 break-words">{v}</span></p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <h3 className="mt-12 text-[17px] font-semibold tracking-tight">The five line templates</h3>
      <dl className="mt-4 divide-y border-y">
        {TEMPLATES.map((r) => (
          <div key={r.t} className="grid gap-1 py-3 sm:grid-cols-[18rem_minmax(0,1fr)] sm:gap-8 sm:py-4">
            <dt className="font-mono text-[14px] font-semibold break-words">{r.t}</dt>
            <dd className="text-[16px] text-muted-foreground">{r.d}</dd>
          </div>
        ))}
      </dl>
    </Chapter>
  );
}

// Real gateway replies (src/gateway.ts handle() with callsign N0CALL). The third step is the text after KEY:, without the callsign.
const SLIPS = [
  { id: "separator", label: "Separator", tx: "MSG N4HUR:BRIDGE ON ROUTE 9 OUT", code: "ERR:SEPARATOR", key: "MSG:N4HUR:BRIDGE ON ROUTE 9 OUT", note: "The line has a space where a colon belongs. The reply carries the corrected line." },
  { id: "case", label: "Case", tx: "wx:97035", code: "ERR:CASE", key: "WX:97035", note: "The template name must be upper case." },
  { id: "zip", label: "Bad ZIP", tx: "WX:9703", code: "ERR:BAD ZIP", key: "WX:97035", note: "A ZIP has five digits. The reply gives the example line for the template." },
];

function Ghost() {
  return (
    <Chapter id="h-ghost" tone="tint">
      <Head id="h-ghost" title="A typo wastes a round trip, so the reply carries the fix.">
        A round trip takes minutes, so a failed line returns a ghost line, a reply that holds the exact line to send next. In the proof set, all 30 ghost lines from 30 malformed requests parsed when keyed back.
      </Head>
      <div className="mt-8 overflow-hidden rounded-lg border border-term-line bg-term text-term-ink sm:mt-10">
        <Tabs defaultValue="separator" className="gap-0">
          <div className="flex items-center gap-3 border-b border-term-line bg-term-2 px-4 py-3">
            <TabsList aria-label="Example slips" className="bg-term">
              {SLIPS.map((s) => (
                <TabsTrigger key={s.id} value={s.id} className="px-3 text-term-dim hover:text-term-ink focus-visible:border-term-ghost focus-visible:ring-term-ghost/40 data-[state=active]:border-term-line data-[state=active]:bg-term-line data-[state=active]:text-term-ink">{s.label}</TabsTrigger>
              ))}
            </TabsList>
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
      </div>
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
        <div className="grid gap-4">
          <div className="border-t border-term-line pt-4">
            <p className="text-[13px] font-semibold text-term-ink">Run 1: over budget</p>
            <p className="mt-1.5 text-[15px] leading-snug text-term-ink sm:mt-2 sm:leading-relaxed">The first reply was 1547 bytes against a budget of 256. The budget hook blocked it. The resend was 187 bytes.</p>
          </div>
          <div className="border-t border-term-line pt-4">
            <p className="text-[13px] font-semibold text-term-ink">Run 2: no callsign</p>
            <p className="mt-1.5 text-[15px] leading-snug text-term-ink sm:mt-2 sm:leading-relaxed">The prompt said not to sign. The Part 97 hook blocked the 138-byte reply, and the resend carried the callsign.</p>
          </div>
          <p className="text-[13px] leading-relaxed text-term-dim">
            Recorded from live kiro-cli runs on 28 Nov 2026. This site does not run the Kiro agent. <Ext href={`${BLOB}/docs/live-runs.md`} className="text-term-ink decoration-term-dim hover:decoration-term-ink">Run log</Ext>
          </p>
        </div>
      </div>
    </Chapter>
  );
}

function Squeezing() {
  return (
    <Chapter id="h-squeeze" tone="tint">
      <Head id="h-squeeze" title="Too long? Rewrite it to fit.">
        When an answer would be cut at the byte budget, an optional model step can rewrite it to fit.
      </Head>
      <Squeeze />
    </Chapter>
  );
}

const DICT_ROWS = [
  { m: "Corpus of 302 strings (proof request lines and replies), script count", b: "39,840", a: "34,784", d: "5,056 bytes, 12.7%" },
  { m: "170 valid proof lines through the shipped compress()", b: "37,038", a: "32,006", d: "5,032 bytes, 13.6%" },
];

function Dictionary() {
  return (
    <Chapter id="h-dict">
      <Head id="h-dict" title="The dictionary is public, and that is what makes it legal on air.">
        Replies use short tokens for common phrases. Part 97 bans encoding that obscures meaning (§97.113(a)(4)) and allows any technique whose technical characteristics are publicly documented (§97.309(a)(4)).
      </Head>
      <div className="mt-8 grid gap-8 sm:mt-10 lg:grid-cols-2 lg:gap-12">
        <div className="max-w-xl text-[16px] leading-relaxed text-muted-foreground">
          <p>
            Every token is a plain swap for an English phrase, for example <C>WND</C> for wind. Nothing is keyed or encrypted. The full table is <Ext href={`${BLOB}/dict/dictionary.json`}>dict/dictionary.json</Ext> in the repository, and anyone can expand a reply with that file and <Ext href={`${BLOB}/src/compress.ts`}>src/compress.ts</Ext>.
          </p>
          <p className="mt-4">
            A change to the dictionary needs a commit, so the published file always matches what goes on air. A model may propose entries, but a filter in <Ext href={`${BLOB}/src/dict-grow.ts`}>src/dict-grow.ts</Ext> decides: at most 4 words, seen at least 3 times, shorter than the phrase, and a net byte saving.
          </p>
        </div>
        <div>
          <p className="text-[13px] font-medium text-muted-foreground">Dictionary growth run, 29 Nov 2026: 18 entries kept, 7 rejected</p>
          <dl className="mt-3 divide-y border-y">
            {DICT_ROWS.map((r) => (
              <div key={r.m} className="py-4">
                <dt className="text-[14px] leading-snug text-muted-foreground">{r.m}</dt>
                <dd className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono tabular-nums">
                  <span className="text-[16px] text-muted-foreground">{r.b}</span>
                  <span aria-hidden="true" className="text-muted-foreground">to</span>
                  <span className="text-[20px] font-semibold text-foreground">{r.a}</span>
                  <span className="font-sans text-[14px] text-muted-foreground">bytes, {r.d} saved</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground">
            The proof results did not change: 98.8% answered and 288.1 bytes on air per request before and after. The corpus is mostly stub text, so the saving shows the filter works and does not predict savings on real traffic. <Ext href={`${BLOB}/docs/dict-growth.md`}>Entries and rejected proposals</Ext>
          </p>
        </div>
      </div>
    </Chapter>
  );
}

const RULES = [
  { s: "§97.119(a)", d: "Every reply ends with the station callsign." },
  { s: "§97.113(a)(4)", d: "No encoding that obscures meaning." },
  { s: "§97.309(a)(4)", d: "The compression dictionary is public in the repo, so it is allowed on air." },
];

function Part97() {
  return (
    <Chapter id="h-97" tone="tint">
      <Head id="h-97" title="Written for FCC Part 97, the US amateur radio rules" />
      <dl className="mt-8 divide-y border-y sm:mt-10">
        {RULES.map((r) => (
          <div key={r.s} className="grid gap-0.5 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8 sm:py-5">
            <dt className="font-mono text-[15px] font-semibold">{r.s}</dt>
            <dd className="text-[16px] leading-relaxed text-muted-foreground">{r.d}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-12 text-[17px] font-semibold tracking-tight">What is not real here</h3>
      <dl className="mt-4 divide-y border-y">
        <div className="grid gap-1 py-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8 sm:py-5">
          <dt className="text-[16px] font-medium">No adapter in use</dt>
          <dd className="text-[16px] leading-relaxed text-muted-foreground">
            A LoRA for the squeeze step on Gemma 4 31B finished training (2 of 2 iterations) and the adapter was downloaded. It is not served and not measured, so the gateway uses no adapter and nothing here claims it does better than the prompted model. <Ext href={`${BLOB}/docs/gemma-adapter.md`}>Status and dataset</Ext>
          </dd>
        </div>
        <div className="grid gap-1 py-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8 sm:py-5">
          <dt className="text-[16px] font-medium">Simulated radio link</dt>
          <dd className="text-[16px] leading-relaxed text-muted-foreground">
            The public demo uses the direct agent, with no model, and live NOAA and Wikipedia data. It acknowledges MSG and EMAIL only. Run locally, EMAIL goes through SMTP to MailHog and MSG is stored. The Kiro agent runs locally with <C>QSOLINK_AGENT=kiro</C>.
          </dd>
        </div>
      </dl>
    </Chapter>
  );
}

function Report() {
  return (
    <Chapter id="h-report">
      <Head id="h-report" title="After the net, one report an emergency manager can read.">
        A local gateway serves <C>GET /api/report</C>, a markdown after-action report built from the traffic log and the MSG mailbox.
      </Head>
      <ul className="mt-8 max-w-3xl divide-y border-y text-[16px] leading-relaxed text-muted-foreground">
        <li className="py-3.5">It counts lines per template, the ghost-line rate, Part 97 refusals and how many replies fit the byte budget.</li>
        <li className="py-3.5">It lists the ICS-213 header fields of stored messages.</li>
        <li className="py-3.5">Every line stays short enough for a narrow terminal, and the last line is the station callsign.</li>
        <li className="py-3.5"><C>QSOLINK_TRAFFIC</C> and <C>QSOLINK_MAILBOX</C> choose the files. The endpoint is part of the local server, not of the public demo.</li>
      </ul>
    </Chapter>
  );
}

export function HowPage() {
  return (
    <>
      <PageHead eyebrow="How it works" title="One line up. One reply down.">With the internet down, HF radio still works. You send one line. A Kiro agent on the internet side answers it once, and hooks check the reply before it goes out.</PageHead>
      <Steps />
      <Ghost />
      <Hooks />
      <Squeezing />
      <Dictionary />
      <Part97 />
      <Report />
    </>
  );
}
