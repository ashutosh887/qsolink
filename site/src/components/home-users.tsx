// Home: who the gateway is for, as plain rows naming the template each group would key.
import { Reveal } from "@/components/reveal";

const USERS = [
  { who: "Emergency net operators", tag: "WX", what: "On an ARES or RACES net, ask for a forecast and alerts between check-ins, without a phone signal." },
  { who: "Shelters", tag: "MSG, EMAIL", what: "Leave a short message for a station by callsign, or send one short email when the gateway has mail set up." },
  { who: "Served agencies", tag: "HFAsk", what: "Get a short answer with its source. Business traffic is refused under Part 97." },
  { who: "Gateway stations", tag: "Open source", what: "Any licensed operator with internet can run the gateway. The code and the compression dictionary are public." },
] as const;

export function HomeUsers() {
  return (
    <section aria-labelledby="h-users" className="border-y bg-muted/40">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6 sm:py-28">
        <Reveal><h2 id="h-users" className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.03em]">Who it is for</h2></Reveal>
        <Reveal as="ul" stagger className="mt-10 divide-y border-y">
          {USERS.map((u) => (
            <li key={u.who} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[15rem_9rem_minmax(0,1fr)] sm:items-baseline">
              <span className="text-[17px] font-semibold tracking-tight">{u.who}</span>
              <span className="font-mono text-[13px] text-signal">{u.tag}</span>
              <span className="text-[15px] leading-relaxed text-pretty text-muted-foreground">{u.what}</span>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
