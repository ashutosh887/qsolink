// Home: what the gateway does, one line per feature, grouped, each linking to the page or file that shows it.
import { ArrowUpRight } from "lucide-react";
import { BLOB } from "@/components/layout";
import { Reveal } from "@/components/reveal";

interface Feature { name: string; text: string; href: string; where: string }

const GROUPS: readonly { label: string; items: readonly Feature[] }[] = [
  {
    label: "On the link",
    items: [
      { name: "Five line templates", text: "WX, POS, EMAIL, MSG and HFAsk. One line in, one reply out, signed with the callsign.", href: "/demo", where: "Demo" },
      { name: "Ghost lines", text: "A bad line gets a reply that carries the corrected line to key next.", href: "/how#h-ghost", where: "How it works" },
      { name: "Per-mode byte budget", text: "256 bytes for hf300, 1024 for hf1200 and 4096 for vara, set in one table.", href: `${BLOB}/src/budget.ts`, where: "src/budget.ts" },
      { name: "Squeeze to fit", text: "A model rewrites a long answer to fit the budget instead of cutting it off.", href: "/how#h-squeeze", where: "How it works" },
      { name: "Six reply languages", text: "Add LANG:TL, ID, MS, VI, TH or ES to a line. A model step, capped per visitor on the public site.", href: "/how#h-squeeze", where: "How it works" },
    ],
  },
  {
    label: "Checks before sending",
    items: [
      { name: "Kiro hooks", text: "Hooks block a reply that is over budget or unsigned, so the agent has to fix it and send again.", href: "/kiro", where: "Kiro" },
      { name: "Part 97 checks", text: "Every reply ends with the callsign, and business traffic is refused.", href: "/how#h-97", where: "How it works" },
    ],
  },
  {
    label: "Data and delivery",
    items: [
      { name: "NOAA outage replay", text: "When NOAA is unreachable, the last forecast comes back marked CACHED with its age.", href: `${BLOB}/src/weather.ts`, where: "src/weather.ts" },
      { name: "EMAIL and MSG", text: "EMAIL goes out over SMTP and MSG lands in a per-callsign mailbox, when configured.", href: `${BLOB}/src/deliver.ts`, where: "src/deliver.ts" },
      { name: "Kiro Crew app", text: "Polls the gateway mailbox every minute and notifies the owner when the gateway is down.", href: "/crew", where: "Crew" },
    ],
  },
  {
    label: "Measured",
    items: [
      { name: "Proof run", text: "98.8% of 200 requests answered within 3 round trips, against 67.6% for the raw answer.", href: "/results", where: "Results" },
    ],
  },
];

export function HomeFeatures() {
  return (
    <section aria-labelledby="h-features" className="mx-auto max-w-6xl px-5 py-20 sm:px-6 sm:py-28">
      <Reveal className="max-w-2xl">
        <h2 id="h-features" className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">What the gateway does</h2>
        <p className="mt-4 text-[17px] leading-relaxed text-pretty text-muted-foreground">Each line links to the page or source file that shows it working.</p>
      </Reveal>

      <div className="mt-10 space-y-8">
        {GROUPS.map((g) => (
          <div key={g.label} className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
            <h3 className="text-[14px] font-semibold text-foreground/80 lg:pt-5">{g.label}</h3>
            <Reveal as="ul" stagger className="divide-y border-y">
              {g.items.map((f) => (
                <li key={f.name}>
                  <a href={f.href} rel={f.href.startsWith("http") ? "noopener" : undefined} className="group grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[13rem_minmax(0,1fr)_auto] sm:items-baseline">
                    <span className="text-[17px] font-semibold tracking-tight group-hover:text-signal">{f.name}</span>
                    <span className="text-[15px] leading-relaxed text-pretty text-muted-foreground">{f.text}</span>
                    <span className="inline-flex items-center gap-1 text-[13px] whitespace-nowrap text-foreground/70 group-hover:text-foreground">
                      {f.where}
                      <ArrowUpRight aria-hidden="true" className="size-3.5" />
                    </span>
                  </a>
                </li>
              ))}
            </Reveal>
          </div>
        ))}
      </div>
    </section>
  );
}
