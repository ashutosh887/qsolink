// Home: a role-play card. You are an operator at a shelter. Each choice keys one real line to /api/key, the reply arrives in a mini terminal, and the session carries over to /demo.
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CPS, isLinkFailure, keyLine } from "@/lib/console";
import { explain, type Meaning } from "@/lib/explain";
import { addToSession, loadSession, takeFirstSend, toExchange, type Exchange } from "@/lib/session";
import { useMedia } from "@/hooks/use-media";
import { cn } from "@/lib/utils";

const CHOICES = [
  { title: "See what the storm is doing", line: "WX:28801", hint: "Forecast and alerts for the shelter's ZIP" },
  { title: "Tell family you are safe", line: "MSG:N4HUR:ALL SAFE AT SHELTER PRI:WELFARE", hint: "A welfare message to another station" },
  { title: "Ask about the floodwater", line: "HFAsk:FLASH FLOOD", hint: "A short answer with its source" },
] as const;

interface Shown { line: string; reply: string; note: string; meaning: Meaning; ex: Exchange }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function HomeOperator() {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [shown, setShown] = useState<Shown[]>([]);
  const [typing, setTyping] = useState<{ line: string; reply: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [said, setSaid] = useState("");
  const screen = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  useEffect(() => { setCount(loadSession().length); }, []);
  useEffect(() => {
    const el = screen.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [shown, typing]);

  const choose = async (line: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try { await exchange(line); } finally { busyRef.current = false; setBusy(null); setTyping(null); }
  };

  const exchange = async (line: string) => {
    setBusy(line);
    setProblem(null);
    setSaid("");
    setTyping({ line, reply: "" });
    let out = await keyLine(line);
    // A visitor's very first line gets one real second try when the simulated link spoils it.
    if (out.kind === "result" && isLinkFailure(out.result) && takeFirstSend()) {
      setSaid("The simulated link lost your first line. Keying it once more.");
      const lost = toExchange(line, out.result);
      setShown((s) => [...s, { line, reply: lost.reply, note: "the simulated link lost your first line, so it was keyed once more", meaning: explain(lost), ex: lost }]);
      addToSession(lost);
      setTyping({ line, reply: "" });
      out = await keyLine(line);
    }
    else if (out.kind === "result") takeFirstSend();
    if (out.kind !== "result") {
      setProblem(out.kind === "limited" ? "The gateway is taking no more lines this minute. Wait a moment and choose again." : "The gateway did not answer. Choose again, or open the radio room.");
      return;
    }
    const ex = toExchange(line, out.result);
    const text = ex.reply;
    if (!reduced) {
      for (let i = 1; i <= text.length; i++) {
        setTyping({ line, reply: text.slice(0, i) });
        await sleep(1000 / CPS / 3); // three times link speed, so the card stays quick
      }
    }
    const meaning = explain(ex);
    const note = isLinkFailure(ex) ? "the simulated link faded, so no checks ran" : `${ex.bytes} of ${ex.budget} bytes`;
    setShown((s) => [...s, { line, reply: text, note, meaning, ex }]);
    setCount(addToSession(ex).length);
    setSaid(`Reply: ${text || "lost on the link"}. ${meaning.title}`);
  };

  const last = shown[shown.length - 1];
  const cta = count > 0 ? "Continue in the radio room" : "Open the radio room";

  return (
    <section id="operator" aria-labelledby="h-operator" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-20 sm:px-6 sm:pb-28">
      <div className="grid overflow-hidden rounded-2xl border bg-card text-card-foreground lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6 p-6 sm:p-9">
          <div>
            <h2 id="h-operator" className="text-[clamp(1.5rem,3vw,2.25rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">You are the operator</h2>
            <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-pretty text-muted-foreground">
              A storm has taken out the cell network. You are at a shelter in Asheville, ZIP 28801, with an HF radio and a car battery. Choose one line to key. The reply is the gateway's own.
            </p>
          </div>
          <ul className="grid gap-3" aria-label="Lines you can key">
            {CHOICES.map((c) => (
              <li key={c.line}>
                <button
                  type="button"
                  onClick={() => void choose(c.line)}
                  disabled={busy !== null}
                  className="group flex min-h-16 w-full flex-col items-start gap-1 rounded-xl border bg-background px-5 py-3.5 text-left transition-colors hover:border-signal hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60"
                >
                  <span className="text-[17px] font-semibold tracking-tight">{c.title}</span>
                  <span className="font-mono text-[13px] break-all text-muted-foreground">{c.line}</span>
                  <span className="sr-only">{c.hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[14px] leading-relaxed text-muted-foreground">Each button keys the line shown under it to the demo gateway over a simulated 300-baud link. Nothing transmits on air.</p>
        </div>

        <div className="flex min-w-0 flex-col border-t bg-term text-term-ink lg:border-t-0 lg:border-l lg:border-term-line">
          <p className="border-b border-term-line px-5 py-3 text-[13px] text-term-dim">Your radio, 7.070 MHz, 300 baud</p>
          <div ref={screen} role="log" aria-live="off" aria-label="Radio log" tabIndex={0}
            className="h-[240px] overflow-y-auto px-5 py-4 font-mono text-[13.5px] leading-[1.7] break-words focus-visible:ring-2 focus-visible:ring-term-ghost/40 focus-visible:outline-none focus-visible:ring-inset sm:h-[280px] sm:text-sm lg:h-auto lg:min-h-[280px] lg:flex-1">
            {shown.length === 0 && !typing && <p className="m-0 text-term-dim">Standing by. Nothing keyed yet. Choose a line on the left.</p>}
            {shown.map((s, i) => (
              <div key={i} className="mb-3">
                <p className="m-0 text-term-ink before:mr-2 before:text-term-dim before:content-['>']">{s.line}</p>
                {s.reply ? (
                  <p className={cn("m-0", s.ex.ghost ? "text-term-warn" : "text-term-rx", "before:mr-2 before:text-term-dim before:content-['<']")}>{s.reply}</p>
                ) : (
                  <p className="m-0 text-term-warn">The link lost this one.</p>
                )}
                <p className="m-0 text-xs text-term-dim">{s.note}</p>
              </div>
            ))}
            {typing && (
              <div>
                <p className="m-0 text-term-ink before:mr-2 before:text-term-dim before:content-['>']">{typing.line}</p>
                <p className="m-0 text-term-rx before:mr-2 before:text-term-dim before:content-['<']">{typing.reply || "..."}</p>
              </div>
            )}
          </div>
          <p className="sr-only" role="status">{said}</p>
          <div className="border-t border-term-line px-5 py-4">
            {problem ? (
              <p role="alert" className="m-0 text-[14.5px] leading-relaxed text-term-warn">{problem}</p>
            ) : last ? (
              <>
                <p className="m-0 text-[15px] font-semibold text-term-ink">{last.meaning.title}</p>
                <p className="mt-1 mb-0 text-[14.5px] leading-relaxed text-term-ink/85">{last.meaning.body}</p>
              </>
            ) : (
              <p className="m-0 text-[14.5px] leading-relaxed text-term-dim">After each reply, a plain-English note says what the gateway did and why.</p>
            )}
            <a href="/demo" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-term-ghost px-4 text-[15px] font-semibold text-term transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-term-ink focus-visible:ring-offset-2 focus-visible:ring-offset-term focus-visible:outline-none">
              {cta}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
