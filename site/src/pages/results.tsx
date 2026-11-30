// Results: QSOLink against the raw-answer baseline on the 200-request proof set, read from proof/results.json.
import { Section } from "@/components/chapter";
import { Ext } from "@/components/ext";
import { PageHead, BLOB } from "@/components/layout";

// Means over 5 runs from proof/results.json, modes.qsolink.stats and modes.baseline.stats.
const STATS = [
  { value: 98.8, base: 67.6, label: "of requests answered within 3 round trips" },
  { value: 94.7, base: 0, label: "of malformed requests still answered" },
  { value: 100, base: 72.3, label: "of replies within 256 bytes" },
  { value: 100, base: 0, label: "of replies signed with the callsign" },
];
const pct = (n: number) => (n === 100 ? "100%" : `${n.toFixed(1)}%`);

// proof/results.json: airtimeSecPerRequest, bytesPerRequest, maxReplyBytes.
const COST: [string, string, string][] = [
  ["Airtime", "9.3 s", "6.4 s"],
  ["Bytes on air", "288", "201"],
  ["Largest reply", "256 bytes", "432 bytes"],
];

// proof/results.json, adaption. A stub model stands in for the hosted model.
const MODEL_STEPS: [string, string][] = [
  ["Reply in Tagalog (LANG:TL) on WX and POS lines", "54 of 68 replies translated. The other 14 failed a check and stayed in English. All 68 fit the budget, ended with the callsign and kept every number."],
  ["Rewrite a long reply instead of cutting it", "68 of 170 replies get cut today. 23 of them fit after a rewrite, with every number kept, 229 bytes shorter on average."],
  ["Turn free text into a template line", "3 of 30 malformed lines were free text. 2 got a suggested line, and both parse."],
  ["Check claims in rewritten HFAsk answers", "30 rewrites checked. 5 had a flagged claim and the gateway sent the source's first sentence instead."],
];

// proof/outage-replay.json, from scripts/outage-replay.mjs: 34 distinct WX ZIPs from the proof set, in three passes.
const OUTAGE: [string, string, string][] = [
  ["NOAA unreachable, nothing cached", "0 of 34", "The NOAA error reaches the operator."],
  ["NOAA up, forecasts cached", "34 of 34", "Live replies."],
  ["NOAA unreachable again, 3 hours later", "34 of 34", "Every reply marked CACHED 3H, signed, within 256 bytes."],
];

function Bar({ name, value, strong }: { name: string; value: number; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_3.75rem] items-center gap-3 text-[14px] tabular-nums">
      <span className={strong ? "font-medium" : "text-muted-foreground"}>{name}</span>
      <div aria-hidden="true" className="h-3 rounded-sm bg-foreground/10"><div className={`bar h-full rounded-sm ${strong ? "bg-signal" : "bg-muted-foreground/40"}`} style={{ width: `${value}%` }} /></div>
      <span className={`text-right ${strong ? "font-semibold" : "text-muted-foreground"}`}>{pct(value)}</span>
    </div>
  );
}

export function ResultsPage() {
  return (
    <>
      <PageHead eyebrow="Results" title="Measured against the raw answer.">
        200 requests, 30 of them malformed on purpose, run 5 times over a simulated 300-baud link that loses 5% of transmissions. The baseline sends the source text as it comes back, with no budget, callsign or ghost line.
      </PageHead>

      <Section id="h-share" title="QSOLink against the baseline">
        <ul className="border-b">
          {STATS.map((s) => (
            <li key={s.label} className="grid items-center gap-4 border-t py-6 sm:py-8 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-12">
              <div>
                <p className="text-[clamp(2.75rem,7vw,5rem)] leading-[0.95] font-semibold tracking-[-0.05em] tabular-nums">{pct(s.value)}</p>
                <p className="mt-2 max-w-xs text-[16px] leading-snug text-muted-foreground">{s.label}</p>
              </div>
              <div className="space-y-2.5">
                <Bar name="QSOLink" value={s.value} strong />
                <Bar name="Baseline" value={s.base} />
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="h-cost" title="What it costs" lead="Ghost lines and second tries take airtime. QSOLink spends 2.9 s more per request and answers 31.2 points more of the requests within 3 round trips.">
        <table className="w-full max-w-3xl text-left text-[16px] tabular-nums">
          <thead>
            <tr className="border-b text-[13px] text-muted-foreground">
              <th scope="col" className="py-3 font-medium">Per request</th>
              <th scope="col" className="py-3 text-right font-medium">QSOLink</th>
              <th scope="col" className="py-3 text-right font-medium">Baseline</th>
            </tr>
          </thead>
          <tbody>
            {COST.map(([k, q, b]) => (
              <tr key={k} className="border-b">
                <th scope="row" className="py-3.5 font-normal">{k}</th>
                <td className="py-3.5 text-right font-semibold">{q}</td>
                <td className="py-3.5 text-right text-muted-foreground">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-6 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          Measured at the gateway with no link, the first reply to each of the 30 malformed lines named a line that parses. For 14 of them that line was the operator's own line, repaired.
        </p>
      </Section>

      <Section id="h-outage" title="When NOAA is unreachable" lead="The gateway keeps the last good forecast for each ZIP. If NOAA fails, it answers with that forecast, marked CACHED with its age. A ZIP nobody has asked for yet has nothing to replay.">
        <table className="w-full max-w-3xl text-left text-[16px] tabular-nums">
          <thead>
            <tr className="border-b text-[13px] text-muted-foreground">
              <th scope="col" className="py-3 font-medium">Pass over 34 ZIPs</th>
              <th scope="col" className="py-3 text-right font-medium">Answered</th>
              <th scope="col" className="hidden py-3 pl-6 font-medium sm:table-cell">Reply</th>
            </tr>
          </thead>
          <tbody>
            {OUTAGE.map(([k, n, r]) => (
              <tr key={k} className="border-b">
                <th scope="row" className="py-3.5 font-normal">{k}</th>
                <td className="py-3.5 text-right font-semibold whitespace-nowrap">{n}</td>
                <td className="hidden py-3.5 pl-6 text-muted-foreground sm:table-cell">{r}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-6 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          The NOAA side of this run is a stand-in that returns the same JSON shapes as api.weather.gov, so it shows the replay path and not NOAA's uptime. The numbers are in <Ext href={`${BLOB}/proof/outage-replay.json`}>proof/outage-replay.json</Ext> and the method is in <Ext href={`${BLOB}/docs/outage-replay.md`}>docs/outage-replay.md</Ext>.
        </p>
      </Section>

      <Section id="h-model" title="Model steps" lead="Four optional steps call a hosted model. On this site they are capped per visitor and per hour.">
        <dl className="max-w-3xl divide-y border-y">
          {MODEL_STEPS.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-8">
              <dt className="text-[16px] font-medium">{k}</dt>
              <dd className="text-[16px] leading-relaxed text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          In this run a stub model stood in for the hosted one and wrote a bad rewrite about one time in five, so the counts show what the gateway's checks keep out.
        </p>
        <p className="mt-4 max-w-3xl text-[16px] leading-relaxed text-muted-foreground">
          A separate script, <code className="font-mono text-[0.9em] text-foreground">npm run grow:dict</code>, asks the model for new entries in the published compression dictionary and keeps only the ones that pass the filter in <code className="font-mono text-[0.9em] text-foreground">src/dict-grow.ts</code>. Its live run is in <Ext href={`${BLOB}/docs/dict-growth.md`}>docs/dict-growth.md</Ext>.
        </p>
      </Section>

      <Section id="h-method" title="How we ran it">
        <div className="max-w-3xl space-y-4 text-[16px] leading-relaxed text-muted-foreground">
          <p>A stub agent stands in for the Kiro model turn, so the run calls no model and no network. The link runs in process at 300 baud and transmits nothing on air. An operator gets up to 3 round trips: after silence or a cut reply they key the same line again, and after a ghost line they key the line it names.</p>
          <p>Every number on this page comes from <Ext href={`${BLOB}/proof/results.json`}>proof/results.json</Ext>. The full table, with standard deviations and a breakdown by template, is in <Ext href={`${BLOB}/proof/results.md`}>proof/results.md</Ext>. Run it again with <code className="font-mono text-[0.9em] text-foreground">npm run proof:gen</code> and <code className="font-mono text-[0.9em] text-foreground">npm run proof</code>.</p>
        </div>
      </Section>
    </>
  );
}
