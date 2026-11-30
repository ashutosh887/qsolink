// Home: the size of the problem, as sourced numbers from the FCC Hurricane Helene status report and FCC licence data.
import { Ext } from "@/components/ext";
import { CountUp, Reveal } from "@/components/reveal";

const FCC_HELENE = "https://docs.fcc.gov/public/attachments/DOC-406099A1.pdf";

const OUTAGES = [
  { value: "38.3%", text: "of cell sites out of service in the affected North Carolina counties." },
  { value: "56.2%", text: "of cell sites out in Buncombe County, which includes Asheville: 195 of 347." },
  { value: "654,220", text: "cable and wireline subscribers out of service across the disaster area." },
] as const;

const BIG = "text-[clamp(3rem,6.4vw,5rem)] leading-[0.95] font-semibold tracking-[-0.05em] tabular-nums";

export function HomeProblem() {
  return (
    <section aria-labelledby="h-problem" className="border-y bg-muted/40">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6 sm:py-28">
        <Reveal>
          <h2 id="h-problem" className="max-w-4xl text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">
            When Hurricane Helene reached western North Carolina, the phone and internet networks went down with the power.
          </h2>
        </Reveal>

        <Reveal as="dl" stagger className="mt-12 grid gap-x-10 gap-y-10 md:grid-cols-3">
          {OUTAGES.map((f) => (
            <div key={f.value} className="border-t border-foreground/25 pt-6">
              <dt className="sr-only">{f.value}</dt>
              <dd className={BIG} aria-hidden="true"><CountUp value={f.value} /></dd>
              <dd className="mt-4 max-w-[30ch] text-[16px] leading-relaxed text-pretty">{f.text}</dd>
            </div>
          ))}
        </Reveal>
        <p className="mt-6 text-[14px] text-muted-foreground">
          Source: <Ext href={FCC_HELENE} className="font-normal text-muted-foreground">FCC Communications Status Report for Hurricane Helene, 2 October 2024</Ext>.
        </p>

        <Reveal stagger className="mt-16 grid gap-x-10 gap-y-8 border-t border-foreground/25 pt-10 md:grid-cols-3">
          <div>
            <p className={BIG}><span className="sr-only">366,243</span><span aria-hidden="true"><CountUp value="366,243" /></span></p>
            <p className="mt-4 max-w-[30ch] text-[16px] leading-relaxed">US amateur radio operators hold HF privileges.</p>
            <p className="mt-3 text-[14px] text-muted-foreground">Source: FCC data via ARRL, 26 Nov 2026.</p>
          </div>
          <div className="md:col-span-2">
            <p className="text-[clamp(1.25rem,2.4vw,1.625rem)] leading-snug font-semibold tracking-tight text-balance">
              HF radio needs no towers and no internet. It works when both are down.
            </p>
            <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-pretty text-muted-foreground">
              The cost is speed. A 300-baud link carries about 30 characters a second, and a round trip takes minutes. An operator inside the outage keys one line to a gateway station that still has internet. QSOLink answers with one reply that fits the link: a forecast, a station position, a short answer, or a receipt for an email or message.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
