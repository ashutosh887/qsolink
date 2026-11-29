// Home: the hero, the console, why the gateway exists, and one line pointing to each other page.
import type { CSSProperties } from "react";
import { Console } from "@/components/console";
import { REPO } from "@/components/layout";
import { FAQ } from "@/components/faq";

const PRIMARY = "inline-flex h-11 items-center rounded-md bg-foreground px-6 text-[15px] font-medium text-background transition-opacity hover:opacity-90";
const SECONDARY = "inline-flex h-11 items-center rounded-md border bg-background px-6 text-[15px] font-medium transition-colors hover:bg-muted";

const ROWS = [
  { n: "01", href: "/how", title: "How it works", text: "Five line templates, one reply, and a ghost line: the reply you get after a typo, which gives the corrected line to send." },
  { n: "02", href: "/results", title: "Results", text: "98.8% of requests answered, against 67.6% for the raw answer." },
  { n: "03", href: "/kiro", title: "Built with Kiro", text: "Kiro hooks check every reply before it goes out." },
  { n: "04", href: "/crew", title: "Kiro Crew", text: "A Kiro Crew app polls the gateway's mailbox every minute and alerts you when the gateway stops answering." },
] as const;

export function HomePage() {
  return (
    <>
      <section className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-5xl flex-col justify-center px-5 py-16 text-center sm:px-6 sm:py-20">
        <h1 className="rise text-[clamp(2.75rem,8vw,5.5rem)] leading-[1.02] font-semibold tracking-[-0.045em] text-balance">Ask the internet over ham&nbsp;radio.</h1>
        <p style={{ "--d": "80ms" } as CSSProperties} className="rise mx-auto mt-6 max-w-2xl text-[clamp(1.125rem,2.2vw,1.5rem)] leading-relaxed text-pretty text-muted-foreground">
          When the internet is down, send one line over shortwave radio (HF) and get one reply back that ends with your callsign.
        </p>
        <div style={{ "--d": "140ms" } as CSSProperties} className="rise mt-8 flex flex-wrap items-center justify-center gap-3">
          <a href="/demo" className={PRIMARY}>Try the demo</a>
          <a href={REPO} rel="noopener" className={SECONDARY}>View source</a>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6"><Console /></div>

      <section className="mx-auto max-w-3xl px-5 py-24 sm:px-6 sm:py-32">
        <p className="text-[clamp(1.5rem,3.4vw,2.25rem)] leading-snug font-semibold tracking-tight text-balance">
          366,243 US amateur radio operators (hams) are licensed to use HF.
        </p>
        <p className="mt-6 text-[17px] leading-relaxed text-muted-foreground">
          After a disaster the cell network and the internet can both go down. HF radio needs neither. The link runs at 300 baud, about 30 characters a second, and a round trip takes minutes, so the gateway answers each line once and asks no follow-up question.
        </p>
        <p className="mt-4 text-[14px] text-muted-foreground">Source: FCC data via ARRL, 26 Nov 2026.</p>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-24 sm:px-6 sm:pb-32">
        <ul className="divide-y border-y">
          {ROWS.map((r) => (
            <li key={r.href}>
              <a href={r.href} className="group grid grid-cols-[2.5rem_1fr] gap-x-4 py-6 sm:grid-cols-[3rem_12rem_1fr] sm:items-baseline">
                <span className="font-mono text-sm text-muted-foreground">{r.n}</span>
                <span className="text-lg font-semibold tracking-tight group-hover:text-signal">{r.title}</span>
                <span className="col-start-2 mt-1 text-[16px] text-muted-foreground sm:col-start-3 sm:mt-0">{r.text}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="h-faq" className="mx-auto max-w-3xl px-5 pb-24 sm:px-6 sm:pb-32">
        <h2 id="h-faq" className="text-[clamp(1.5rem,3vw,2.25rem)] leading-[1.15] font-semibold tracking-[-0.025em]">Questions</h2>
        <FAQ />
      </section>

      <section className="border-t bg-muted/40">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-8 px-5 py-24 text-center sm:px-6">
          <p className="text-[clamp(1.5rem,3.4vw,2.25rem)] font-semibold tracking-tight text-balance">Every reply ends with your callsign, as FCC Part 97 requires.</p>
          <a href="/demo" className={PRIMARY}>Try the demo</a>
        </div>
      </section>
    </>
  );
}
