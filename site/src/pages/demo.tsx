// Demo: the live console over the simulated 300-baud link, with the five templates beside it.
import { Console } from "@/components/console";
import { PageHead } from "@/components/layout";

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts from NOAA", e: "WX:97035" },
  { t: "POS:<CALLSIGN>", d: "Last position from aprs.fi", e: "POS:W1AW" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source", e: "HFAsk:WHAT IS A FIRE WEATHER WATCH" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station", e: "MSG:N4HUR:BRIDGE ON ROUTE 9 OUT" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email", e: "EMAIL:ops@example.org:SHELTER:12 BEDS FREE" },
];

export function DemoPage() {
  return (
    <>
      <PageHead eyebrow="Demo" title="Key one line.">Type a line and send it. The reply comes back at 300 baud over a simulated link. Nothing transmits on air.</PageHead>
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <Console />
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-12 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">What you are seeing</h2>
        <ul className="mt-4 grid max-w-3xl gap-2.5 text-[15.5px] leading-relaxed text-muted-foreground">
          <li>The radio link is simulated: a 300-baud link with fades and dropped bytes. Nothing transmits on air.</li>
          <li>The public demo uses the direct agent, with no model, and live NOAA and Wikipedia data. The Kiro agent runs locally.</li>
          <li>MSG and EMAIL are acknowledged only. Run locally, EMAIL goes to MailHog and MSG goes to a mailbox file.</li>
          <li>A bad line returns a ghost line. Key the text after <code className="font-mono text-[0.9em] text-foreground">KEY:</code> to continue.</li>
        </ul>
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">The five templates</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">Type these into the console. The chips under the console fill in the common ones.</p>
        <dl className="mt-5 divide-y border-y">
          {TEMPLATES.map((r) => (
            <div key={r.t} className="grid gap-1 py-4 sm:grid-cols-[17rem_minmax(0,1fr)_minmax(0,1.3fr)] sm:gap-6">
              <dt className="font-mono text-[14px] font-semibold">{r.t}</dt>
              <dd className="text-[15px] text-muted-foreground">{r.d}</dd>
              <dd className="font-mono text-[13px] break-words text-muted-foreground">{r.e}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
