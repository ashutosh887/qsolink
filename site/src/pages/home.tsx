// Home: the hero with a recorded exchange, the "You are the operator" card that keys real lines, the size of the problem, a disaster-day walkthrough, who it is for, how Kiro is used, what the gateway does, the FAQ and a closing link to the demo.
import type { CSSProperties } from "react";
import { HeroReplay } from "@/components/hero-replay";
import { HomeOperator } from "@/components/home-operator";
import { REPO, VIDEO } from "@/components/layout";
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
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-6 sm:py-20 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-14">
        <div>
          <h1 className="rise text-[clamp(2.5rem,6.2vw,4.75rem)] leading-[1.02] font-semibold tracking-[-0.045em] text-balance">Ask the internet over ham&nbsp;radio.</h1>
          <p style={{ "--d": "80ms" } as CSSProperties} className="rise mt-6 max-w-xl text-[clamp(1.0625rem,2vw,1.375rem)] leading-relaxed text-pretty text-muted-foreground">
            When the internet is down, send one line over shortwave radio (HF) and get one reply back that ends with your callsign.
          </p>
          <p style={{ "--d": "110ms" } as CSSProperties} className="rise mt-3 max-w-xl text-[16px] leading-relaxed text-pretty">Made for licensed HF operators, ARES/RACES teams and emergency managers. Built with Kiro.</p>
          <div style={{ "--d": "140ms" } as CSSProperties} className="rise mt-8 flex flex-wrap items-center gap-3">
            <a href="/demo" className={PRIMARY}>Try it</a>
            <a href={REPO} rel="noopener" className={SECONDARY}>View source</a>
            <a href={VIDEO} rel="noopener" className={SECONDARY}>Watch the video</a>
          </div>
          <p className="mt-4 max-w-md text-[14px] leading-relaxed text-muted-foreground">No radio needed. Try a real line in <a href="#operator" className="underline underline-offset-4">the operator card below</a>.</p>
        </div>
        <div style={{ "--d": "200ms" } as CSSProperties} className="rise"><HeroReplay /></div>
      </section>

      <HomeOperator />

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
            <a href="/demo" className={PRIMARY}>Try it</a>
            <a href={REPO} rel="noopener" className={SECONDARY}>View source</a>
          </div>
        </div>
      </section>
    </>
  );
}
