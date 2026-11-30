// Home: a disaster day as a station log beside a short narrative, from the outage to the signed reply.
import { Reveal } from "@/components/reveal";

const REPLY = "Tonight: Light Rain, 45F, wind 3 to 15 mph ENE Monday: Light Rain, 54F, wind 8 to 21 mph S ALERTS: Wind Advisory N0CALL";

const LOG = [
  { tag: "NET", text: "Cell sites out. Home internet out. Phones show no service.", key: false },
  { tag: "OPR", text: "Operator powers the HF set from a battery and calls the gateway.", key: false },
  { tag: "TX", text: "WX:97035", key: true },
  { tag: "GW", text: "NOAA read. Reply checked: under budget, signed, no business traffic.", key: false },
  { tag: "RX", text: REPLY, key: true },
] as const;

export function HomeWalkthrough() {
  return (
    <section aria-labelledby="h-day" className="mx-auto max-w-6xl px-5 py-20 sm:px-6 sm:py-28">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:gap-16">
        <Reveal>
          <h2 id="h-day" className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">A disaster day, one line at a time</h2>
          <p className="mt-5 max-w-[44ch] text-[17px] leading-relaxed text-pretty text-muted-foreground">The network is down, so the operator asks for one thing and gets one answer. The gateway keeps the reply small enough to clear a fading 300-baud path, and it signs it.</p>
          <p className="mt-4 max-w-[44ch] text-[15px] leading-relaxed text-muted-foreground">The reply is the gateway's own text for ZIP 97035. Weather wording changes with each NOAA update.</p>
        </Reveal>
        <div className="overflow-hidden rounded-lg border bg-muted/50">
          <p className="border-b px-5 py-3 text-[13px] text-muted-foreground">Station log, hf300 mode</p>
          <Reveal as="ol" stagger="slow" className="divide-y font-mono text-[14px] sm:text-[15px]">
            {LOG.map((l) => (
              <li key={l.tag} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-3 px-5 py-4">
                <span className={l.key ? "text-signal" : "text-muted-foreground"}>{l.tag}</span>
                <span className={`leading-relaxed break-words ${l.key ? "" : "text-muted-foreground"}`}>{l.text}</span>
              </li>
            ))}
          </Reveal>
          <Reveal className="flex items-center gap-3 border-t px-5 py-3 text-[13px] text-muted-foreground">
            <div role="img" aria-label="119 of 256 bytes" className="h-2 w-32 overflow-hidden rounded-full bg-foreground/10"><div className="rv-bar h-full bg-signal" style={{ width: "46.5%" }} /></div>
            <span className="tabular-nums">119 of 256 bytes, ends with the callsign</span>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
