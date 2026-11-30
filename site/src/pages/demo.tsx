// Demo: a short page head, then the radio room inside the page width; the reference tables for line formats and keys sit below it.
import { PageHead } from "@/components/layout";
import { RadioRoom } from "@/components/radio-room";
import { LANG_CODES } from "@/lib/console";

const TEMPLATES = [
  { t: "WX:<ZIP>", d: "Forecast and alerts from NOAA", e: "WX:97035" },
  { t: "HFAsk:<QUESTION>", d: "Short answer with its source", e: "HFAsk:FLASH FLOOD" },
  { t: "MSG:<CALLSIGN>:<TEXT>", d: "Message to a station", e: "MSG:N4HUR:BRIDGE OUT ON ROUTE 9" },
  { t: "EMAIL:<TO>:<SUBJECT>:<BODY>", d: "Short email", e: "EMAIL:ops@example.org:SHELTER:12 BEDS FREE" },
  { t: "POS:<CALLSIGN>", d: "Last position from aprs.fi", e: "POS:W1AW" },
  { t: "<line> LANG:<code>", d: `Ask for the reply in ${LANG_CODES.join(", ")}`, e: "WX:97035 LANG:TL" },
];

const COMMANDS = [
  { k: "HELP", d: "Lists the templates with an example of each. Stays in your browser." },
  { k: "CLEAR", d: "Empties the log." },
  { k: "HISTORY", d: "Lists the lines you keyed this visit." },
  { k: "Up, Down", d: "Recall earlier lines." },
  { k: "Tab", d: "After a failure, fills the input with the line the ghost suggests." },
  { k: "Start here", d: "Four missions. Each fills a line; it ticks when the gateway's reply fits it. Lines keyed on the home page count." },
  { k: "Run Disaster day", d: "Plays a five-line session. Stop ends it. Typing is off while it runs." },
  { k: "Full screen", d: "Gives the radio room the whole display. Esc leaves it." },
  { k: "Sound", d: "Off until you turn it on and confirm. Then each reply plays one short Bell 103 burst. Full reply plays all of it." },
];

export function DemoPage() {
  return (
    <>
      <PageHead eyebrow="Try it" title="Key one line, get one reply.">
        Build a line from the five templates, add a priority, the ICS-213 layout or a reply language, and send it through the gateway.
      </PageHead>
      <RadioRoom />
      <div id="reference" className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5 pt-14 pb-8 sm:px-6">
        <div>
          <h2 className="text-[clamp(1.75rem,3.6vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.03em]">Reference</h2>
          <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted-foreground">What the radio room does, the five line formats and the keys.</p>
        </div>
        <a href="#room" className="inline-flex h-11 items-center rounded-md border bg-background px-5 text-[15px] font-medium transition-colors hover:bg-muted">Back to the radio room</a>
      </div>
      <section className="mx-auto max-w-6xl px-5 pb-12 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">How the radio room works</h2>
        <ul className="mt-4 grid max-w-3xl gap-2.5 text-[15.5px] leading-relaxed text-muted-foreground">
          <li>Disaster day plays five lines through the same gateway: WX, HFAsk, MSG, POS and one mistake. The replies are the gateway's own, not recordings. The link can still lose a line, and the script keys it again. After the mistake, the ghost line is accepted as Tab does it.</li>
          <li>The link fades and drops bytes, so some lines never arrive, as on HF. If the very first line you key is lost or cut, the room keys it once more for you and says so in the log.</li>
          <li>A bad line returns a ghost line, a reply that names the line to send next. Press Tab, or send the text after <code className="font-mono text-[0.9em] text-foreground">KEY:</code>, to continue.</li>
        </ul>
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-12 sm:px-6">
        <h2 className="text-[22px] font-semibold tracking-tight">Line formats</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">The builder in the radio room writes these for you. Type one in the line box, or pick an example to fill it in. Case matters: <code className="font-mono text-[0.9em] text-foreground">HFAsk</code> keeps its lowercase letters.</p>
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
        <h2 className="text-[22px] font-semibold tracking-tight">Commands and keys</h2>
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
