// Demo: the live console over the simulated 300-baud link, with the line formats and console commands beside it.
import { Console } from "@/components/console";
import { PageHead } from "@/components/layout";
import { LANG_CODES } from "@/lib/console";

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts from NOAA", e: "WX:97035" },
  { t: "POS:<CALLSIGN>", d: "Last position from aprs.fi", e: "POS:W1AW" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source", e: "HFAsk:FLASH FLOOD" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station", e: "MSG:N4HUR:BRIDGE OUT ON ROUTE 9" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email", e: "EMAIL:ops@example.org:SHELTER:12 BEDS FREE" },
  { t: "<line> LANG:<code>", d: `Ask for the reply in ${LANG_CODES.join(", ")}`, e: "WX:97035 LANG:TL" },
];

const COMMANDS = [
  { k: "HELP", d: "Lists the templates with an example of each. Stays in your browser." },
  { k: "CLEAR", d: "Empties the log." },
  { k: "HISTORY", d: "Lists the lines you keyed this visit." },
  { k: "Up, Down", d: "Recall earlier lines." },
  { k: "Tab", d: "After a failure, fills the input with the line the ghost suggests." },
  { k: "Run Disaster day", d: "Plays a five-line session. Stop ends it. Typing is off while it runs." },
  { k: "Full screen", d: "Opens the console over the whole window with a status strip. Esc exits." },
];

export function DemoPage() {
  return (
    <>
      <PageHead eyebrow="Demo" title="Key one line.">Type a line and send it. The reply comes back over a simulated 300-baud link, about 30 characters a second. Nothing transmits on air.</PageHead>
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <Console variant="demo" />
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-12 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">About this demo</h2>
        <ul className="mt-4 grid max-w-3xl gap-2.5 text-[15.5px] leading-relaxed text-muted-foreground">
          <li>Disaster day plays five lines through the same gateway: WX, HFAsk, MSG, POS and one mistake. The replies are the gateway's own, not recordings. The simulated link can still lose a line, and the script keys it again. After the mistake, the ghost line is accepted as Tab does it.</li>
          <li>The link fades and drops bytes, so some lines never arrive, as on real HF.</li>
          <li>The public demo answers with plain code and no model, using live NOAA and Wikipedia data. The Kiro agent runs only on a local machine.</li>
          <li>Model steps run on the public site under spend caps. A <code className="font-mono text-[0.9em] text-foreground">LANG</code> reply is model-written when a step runs, and the console prints a note when it does. When a cap is spent, the console says the steps are capped, asks you to try again later, and the reply comes from plain code.</li>
          <li>MSG and EMAIL are acknowledged only. Run locally, EMAIL goes to MailHog and MSG goes to a mailbox file.</li>
          <li>A bad line returns a ghost line, a reply that names the line to send next. Press Tab, or send the text after <code className="font-mono text-[0.9em] text-foreground">KEY:</code>, to continue.</li>
        </ul>
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-12 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Line formats</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">Type these into the console, or click an example under it to fill one in. Case matters: <code className="font-mono text-[0.9em] text-foreground">HFAsk</code> keeps its lowercase letters.</p>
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
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Console commands and keys</h2>
        <dl className="mt-5 divide-y border-y">
          {COMMANDS.map((r) => (
            <div key={r.k} className="grid gap-1 py-3.5 sm:grid-cols-[17rem_minmax(0,1fr)] sm:gap-6">
              <dt className="font-mono text-[14px] font-semibold">{r.k}</dt>
              <dd className="text-[15px] text-muted-foreground">{r.d}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
