// Home: the hero, the console, the size of the problem, a disaster-day walkthrough, who it is for, how Kiro is used, what the gateway does, the FAQ and a closing link to the demo.
import type { CSSProperties } from "react";
import { Console } from "@/components/console";
import { REPO } from "@/components/layout";
import { FAQ } from "@/components/faq";
import { HomeFeatures } from "@/components/home-features";
import { HomeProblem } from "@/components/home-problem";
import { HomeWalkthrough } from "@/components/home-walkthrough";
import { HomeUsers } from "@/components/home-users";
import { HomeKiro } from "@/components/home-kiro";

const PRIMARY = "inline-flex h-11 items-center rounded-md bg-foreground px-6 text-[15px] font-medium text-background transition-opacity hover:opacity-90";
const SECONDARY = "inline-flex h-11 items-center rounded-md border bg-background px-6 text-[15px] font-medium transition-colors hover:bg-muted";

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

      <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 sm:pb-28"><Console /></div>

      <HomeProblem />
      <HomeWalkthrough />
      <HomeUsers />
      <HomeKiro />
      <HomeFeatures />

      <section aria-labelledby="h-faq" className="border-t">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6 sm:py-28">
        <h2 id="h-faq" className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.03em]">Questions</h2>
        <FAQ />
        </div>
      </section>

      <section className="border-t bg-muted/40">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-8 px-5 py-24 text-center sm:px-6">
          <p className="text-[clamp(1.5rem,3.4vw,2.25rem)] font-semibold tracking-tight text-balance">Every reply ends with your callsign, as FCC Part 97 requires.</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a href="/demo" className={PRIMARY}>Try the demo</a>
            <a href={REPO} rel="noopener" className={SECONDARY}>View source</a>
          </div>
        </div>
      </section>
    </>
  );
}
