// The gateway console: keys one line to /api/key, crawls it and the reply at 300 baud, plays opt-in modem tones and shows the ghost's next line.
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CornerDownLeft, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { GhostMark } from "@/components/ghost-mark";
import { useMedia } from "@/hooks/use-media";
import { cn } from "@/lib/utils";
import { CPS, DEFAULT_BUDGET, EXAMPLES, FIRST_LINE, GREETING, HFASK_EXAMPLE, LINK_QUIPS, REPLAY, keyLine, quipFor } from "@/lib/console";

type LineKind = "tx" | "unsent" | "rx" | "rx-err" | "why";
interface LogLine { id: number; kind: LineKind; text: string }
type Tone = "idle" | "live" | "good" | "warn" | "bad";
interface Guide { quip: string; line: string | null; scared: number }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const IDLE_LINES: LogLine[] = [{ id: 0, kind: "why", text: "Standing by on 7.070 MHz. Nothing keyed yet." }];
const utf8 = new TextEncoder();
export const LINE_INPUT_ID = "line";

const LINE_STYLE: Record<LineKind, string> = {
  tx: "text-term-ink before:content-['>_'] before:text-term-dim",
  unsent: "text-term-dim line-through before:content-['>_'] before:text-term-dim",
  rx: "text-term-rx before:content-['<_'] before:text-term-dim",
  "rx-err": "text-term-warn before:content-['<_'] before:text-term-dim",
  why: "text-term-dim",
};
const DOT: Record<Tone, string> = {
  idle: "bg-term-dim",
  live: "bg-term-warn shadow-[0_0_0_4px_oklch(0.84_0.14_80/0.18)] motion-safe:animate-pulse",
  good: "bg-term-rx",
  warn: "bg-term-warn",
  bad: "bg-term-bad",
};

export function Console() {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const canHover = useMedia("(hover: hover)");
  const wide = useMedia("(min-width: 640px)");

  const [lines, setLines] = useState<LogLine[]>(IDLE_LINES);
  const [state, setState] = useState<{ text: string; tone: Tone }>({ text: "Standing by", tone: "idle" });
  const [guide, setGuide] = useState<Guide | null>({ quip: GREETING, line: FIRST_LINE, scared: 0 });
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  const [bytes, setBytes] = useState(0);
  const [settledBytes, setSettledBytes] = useState(0);
  const [airMs, setAirMs] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [tones, setTones] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const muteRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<string | null>(FIRST_LINE);
  const filledRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const tonesRef = useRef(false); // sound is opt-in: nothing plays until the operator turns tones on
  const ctxRef = useRef<AudioContext | null>(null);
  const idRef = useRef(1);
  const rootRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef(0); // id of the running replay; 0 when none, so any interaction ends it by zeroing this
  const replayedRef = useRef(false);
  const [replaying, setReplaying] = useState(false);

  useEffect(() => {
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  // Two-tone FSK, Bell 103 originate pair. The context is created on a user gesture, only after consent.
  const audio = useCallback((): AudioContext | null => {
    if (!tonesRef.current) return null;
    ctxRef.current ??= new AudioContext();
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    return ctxRef.current;
  }, []);
  const tone = useCallback((ch: string) => {
    const c = audio();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = ch.charCodeAt(0) & 1 ? 1270 : 1070; // mark / space
    g.gain.value = 0.04;
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + (1 / CPS) * 0.9);
  }, [audio]);

  const addLine = (kind: LineKind, text: string): number => {
    const id = idRef.current++;
    setLines((ls) => [...ls, { id, kind, text }]);
    return id;
  };
  const patchLine = (id: number, patch: Partial<LogLine>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  // Types text onto the log at 30 characters a second, keying a tone per character unless the line was never sent.
  const crawl = async (id: number, text: string, opts: { quiet?: boolean; live?: () => boolean; onBytes?: (n: number) => void } = {}) => {
    if (reduced) { patchLine(id, { text }); return; }
    let shown = "";
    let n = 0;
    for (const ch of text) {
      if (opts.live && !opts.live()) return;
      shown += ch;
      patchLine(id, { text: shown });
      if (!opts.quiet) tone(ch);
      n += utf8.encode(ch).length;
      opts.onBytes?.(n);
      await sleep(1000 / CPS);
    }
  };

  // why: a log line for failures where no reply arrived to explain itself. Null when the reply is the error.
  const showGhost = (why: string | null, line: string | null, quip: string) => {
    if (why) addLine("why", why);
    nextRef.current = line;
    filledRef.current = null;
    setGuide((g) => ({ quip, line, scared: (g?.scared ?? 0) + 1 }));
    setAnnounce([why, quip, line ? `Next line to key: ${line}` : ""].filter(Boolean).join(" "));
  };

  // Any interaction ends a running replay at once and puts the console back to its first state.
  const stopReplay = () => {
    replayedRef.current = true;
    if (!replayRef.current) return;
    replayRef.current = 0;
    setReplaying(false);
    setLines(IDLE_LINES);
    setState({ text: "Standing by", tone: "idle" });
    setGuide({ quip: GREETING, line: FIRST_LINE, scared: 0 });
    nextRef.current = FIRST_LINE;
    setBytes(0);
    setSettledBytes(0);
    setAirMs(0);
    setAnnounce("");
  };

  // A recorded exchange played from a local script: no network, no sound. It starts once, when the console is in view.
  const playReplay = async () => {
    if (replayedRef.current || busyRef.current) return;
    replayedRef.current = true;
    const mine = (replayRef.current = Date.now());
    const live = () => replayRef.current === mine;
    const rows = idRef.current;
    idRef.current += 4;
    setReplaying(true);
    setGuide(null);
    nextRef.current = null;
    const [slip, ghost, fix, ok] = [REPLAY.slip, REPLAY.ghostReply, REPLAY.fixed, REPLAY.okReply];
    const end = () => {
      replayRef.current = 0;
      setReplaying(false);
      setState({ text: "Standing by", tone: "idle" });
      setGuide({ quip: GREETING, line: FIRST_LINE, scared: 0 });
      nextRef.current = FIRST_LINE;
    };
    if (reduced) {
      setLines([{ id: rows, kind: "tx", text: slip }, { id: rows + 1, kind: "rx-err", text: ghost }, { id: rows + 2, kind: "tx", text: fix }, { id: rows + 3, kind: "rx", text: ok }]);
      setBytes(utf8.encode(ok).length);
      setSettledBytes(utf8.encode(ok).length);
      return end();
    }
    setLines([]);
    const type = async (offset: number, kind: LineKind, text: string, onBytes?: (n: number) => void) => {
      const id = rows + offset;
      setLines((ls) => [...ls, { id, kind, text: "" }]);
      await crawl(id, text, { quiet: true, live, onBytes });
    };
    setState({ text: "Recorded replay", tone: "live" });
    await sleep(500);
    if (!live()) return;
    await type(0, "tx", slip);
    await sleep(500);
    if (!live()) return;
    setGuide(null);
    await type(1, "rx-err", ghost, setBytes);
    if (!live()) return;
    setGuide({ quip: quipFor(ghost), line: fix, scared: 1 });
    nextRef.current = fix;
    await sleep(1400);
    if (!live()) return;
    setBytes(0);
    await type(2, "tx", fix);
    await sleep(500);
    if (!live()) return;
    await type(3, "rx", ok, setBytes);
    if (!live()) return;
    setSettledBytes(utf8.encode(ok).length);
    await sleep(600);
    if (live()) end();
  };

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) { io.disconnect(); void playReplay(); }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    busyRef.current = false;
    setBusy(false);
    if (canHover) requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const key = async (raw: string) => {
    const line = raw.trim();
    if (!line || busyRef.current) return;
    stopReplay();
    busyRef.current = true;
    setBusy(true);
    nextRef.current = null;
    setAirMs(0);
    setBytes(0);
    setSettledBytes(0);
    setValue("");
    setGuide(null);
    setAnnounce("");
    audio();
    setState({ text: "Sending", tone: "live" });
    const tx = addLine("tx", "");

    const outcome = await keyLine(line);
    if (outcome.kind !== "result") {
      patchLine(tx, { kind: "unsent" });
      await crawl(tx, line, { quiet: true });
      if (outcome.kind === "limited") {
        setState({ text: "Refused", tone: "bad" });
        showGhost(`Not sent. ${outcome.error ?? "The gateway is taking no more lines this minute."}`, line, LINK_QUIPS.limited);
      } else if (outcome.kind === "offline") {
        setState({ text: "Gateway offline", tone: "bad" });
        const deviceOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        showGhost(
          deviceOffline ? "Not sent. This device has no connection." : "Not sent. The gateway did not answer.",
          line,
          deviceOffline ? "No connection from here. Reconnect, then key the same line." : LINK_QUIPS.offline,
        );
      } else {
        // 5xx is the gateway's fault, so the same line is worth keying again. Anything else is the line's, so start from a known good one.
        const theirs = /^(server error|HTTP 5)/.test(outcome.error);
        setState({ text: "Refused", tone: "bad" });
        showGhost(
          `Not sent. The gateway returned an error: ${outcome.error}.`,
          theirs ? line : FIRST_LINE,
          theirs ? "The gateway hit an error on its side. Key the same line again, or try an example below." : LINK_QUIPS.error,
        );
      }
      return finish();
    }

    const data = outcome.result;
    await crawl(tx, data.status === "cut-up" ? line.slice(0, data.up.bytes) : line);
    setAirMs(data.up.ms);

    if (data.status === "lost-up") {
      setState({ text: "Lost going up", tone: "bad" });
      showGhost("Your line was lost on the way up. It never reached the gateway.", data.nextLine, LINK_QUIPS["lost-up"]);
      return finish();
    }
    if (data.status === "cut-up") {
      setState({ text: "Cut by a fade", tone: "warn" });
      showGhost("A fade cut your line mid-send. It never reached the gateway.", data.nextLine, LINK_QUIPS["cut-up"]);
      return finish();
    }

    setState({ text: "Awaiting reply", tone: "live" });
    if (!reduced) await sleep(600);
    setState({ text: "Receiving", tone: "live" });
    if (data.budget) setBudget(data.budget);
    if (data.reply) {
      const rx = addLine(data.ghost ? "rx-err" : "rx", "");
      await crawl(rx, data.reply, { onBytes: setBytes });
    }
    setAirMs(data.up.ms + data.down.ms);
    setBytes(data.down.bytes);
    setSettledBytes(data.down.bytes);

    if (data.status === "lost-down") {
      setState(data.reply ? { text: "Reply faded", tone: "warn" } : { text: "Reply lost", tone: "bad" });
      showGhost("The reply faded out on the way down.", data.nextLine, LINK_QUIPS["lost-down"]);
    } else if (data.ghost) {
      setState({ text: "Not accepted", tone: "warn" });
      // A refusal with no corrected line (Part 97, no source) still names a line that will work.
      const retry = data.nextLine && data.nextLine !== line
        ? data.nextLine
        : data.reply.startsWith("ERR:NO SOURCE") && line !== HFASK_EXAMPLE ? HFASK_EXAMPLE : data.nextLine ?? (line !== FIRST_LINE ? FIRST_LINE : HFASK_EXAMPLE);
      showGhost(null, retry, quipFor(data.reply));
    } else {
      setState({ text: "Reply received", tone: "good" });
      setAnnounce(`Reply: ${data.reply}`);
    }
    finish();
  };

  const fill = (text: string) => {
    stopReplay();
    setValue(text);
    inputRef.current?.focus({ preventScroll: true });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    if (!value.trim()) {
      if (nextRef.current) return fill(nextRef.current);
      const msg = "Nothing to send. Type one line, or pick an example below.";
      stopReplay();
      addLine("why", msg);
      setAnnounce(msg);
      return;
    }
    void key(value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (busyRef.current) return;
    const next = nextRef.current;
    if (e.key === "Tab" && !e.shiftKey && next && !value && filledRef.current !== next) {
      filledRef.current = next;
      e.preventDefault();
      fill(next);
    }
    if (!value && /^[1-5]$/.test(e.key)) {
      e.preventDefault();
      const ex = EXAMPLES[Number(e.key) - 1];
      if (ex) fill(ex.line);
    }
  };

  // Sound is opt-in: turning tones on asks first, turning them off does not.
  const onSoundClick = () => {
    if (tonesRef.current) { tonesRef.current = false; setTones(false); return; }
    setConsentOpen(true);
  };
  const confirmTones = () => {
    tonesRef.current = true;
    setTones(true);
    audio();
  };

  const ratio = Math.min(1, bytes / budget);
  const inputBytes = utf8.encode(value).length;
  const ready = value.trim().length > 0 && !busy;

  return (
    <TooltipProvider delayDuration={300}>
    <div ref={rootRef} className="mx-auto w-full max-w-[880px]">
      <div className="overflow-hidden rounded-2xl bg-term text-term-ink shadow-[0_0_0_1px_oklch(0.2_0.01_160/0.9),0_40px_80px_-32px_oklch(0.2_0.02_160/0.55),0_16px_32px_-16px_oklch(0.2_0.02_160/0.35)]">
        <div className="flex items-center justify-between gap-3 border-b border-term-line px-4 py-3 text-[13px]">
          <p className="flex min-w-0 items-center gap-2.5 font-medium">
            <i aria-hidden="true" className={cn("size-2 shrink-0 rounded-full transition-colors", DOT[state.tone])} />
            <span role="status" className="truncate">{state.text}</span>
          </p>
          <div className="flex items-center gap-3 font-mono text-xs text-term-dim sm:gap-4">
            <span className="hidden sm:inline">7.070 MHz</span>
            <span className="hidden min-[420px]:inline">300 baud</span>
            <button
              ref={muteRef}
              type="button"
              onClick={onSoundClick}
              aria-pressed={tones}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border border-term-line bg-term-2 px-2.5 py-1 font-sans text-xs whitespace-nowrap transition-colors hover:text-term-ink focus-visible:ring-2 focus-visible:ring-term-ghost/60 focus-visible:outline-none",
                tones && "border-term-dim/50 text-term-ink",
              )}
            >
              {tones ? <Volume2 className="size-3.5" aria-hidden="true" /> : <VolumeX className="size-3.5" aria-hidden="true" />}
              Sound {tones ? "on" : "off"}
            </button>
          </div>
        </div>

        <div
          ref={screenRef}
          role="log"
          aria-live="off"
          aria-label={replaying ? "Link log, a recorded replay" : "Link log"}
          tabIndex={0}
          className="h-[200px] overflow-y-auto px-5 py-4 font-mono text-[13.5px] leading-[1.7] break-words focus-visible:ring-2 focus-visible:ring-term-ghost/40 focus-visible:outline-none focus-visible:ring-inset sm:h-[220px] sm:text-sm"
        >
          {lines.map((l) => (
            <p key={l.id} className={cn("m-0 whitespace-pre-wrap", LINE_STYLE[l.kind])}>{l.text}</p>
          ))}
        </div>
        <p className="sr-only" role="status" aria-live="polite">{announce}</p>

        {guide && (
          <div className="mx-3 mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-xl border border-term-ghost/15 bg-term-ghost/[0.06] px-3 py-2.5">
            <GhostMark
              key={guide.scared}
              eye="var(--term)"
              className={cn("h-[26px] w-[22px] text-term-ghost", guide.scared > 0 && "motion-safe:animate-scared")}
            />
            <p className="m-0 min-w-0 flex-1 basis-[calc(100%-34px)] text-[13.5px] sm:basis-0 leading-snug text-term-ink/90">{guide.quip}</p>
            {guide.line && (
              <button
                type="button"
                onClick={() => { audio(); if (nextRef.current) fill(nextRef.current); }}
                className="w-full rounded-md bg-term-ghost px-2.5 py-2 text-left [overflow-wrap:anywhere] sm:w-auto sm:max-w-[48%] sm:shrink-0 sm:py-1.5 font-mono text-[12.5px] font-semibold text-term transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-term-ghost/60 focus-visible:ring-offset-2 focus-visible:ring-offset-term focus-visible:outline-none"
              >
                Use {guide.line}
              </button>
            )}
          </div>
        )}

        <form onSubmit={onSubmit} autoComplete="off" className="mx-3 flex items-center gap-2.5 rounded-xl border border-term-line bg-term-2 py-1.5 pr-1.5 pl-4 transition-colors focus-within:border-term-ghost focus-within:ring-2 focus-within:ring-term-ghost">
          <label htmlFor={LINE_INPUT_ID} className="sr-only">Line to key</label>
          <span aria-hidden="true" className="font-mono text-term-dim">&gt;</span>
          <input
            id={LINE_INPUT_ID}
            ref={inputRef}
            value={value}
            onFocus={stopReplay}
            onChange={(e) => { stopReplay(); setValue(e.target.value); }}
            onKeyDown={onKeyDown}
            readOnly={busy}
            aria-busy={busy}
            aria-describedby="line-hint"
            type="text"
            maxLength={300}
            spellCheck={false}
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="send"
            placeholder={wide ? "Type one line, or pick one below" : "Type one line"}
            className="min-w-0 flex-1 bg-transparent py-2 font-mono text-[16px] sm:text-[15px] text-term-ink uppercase outline-none placeholder:font-sans placeholder:text-[13.5px] sm:placeholder:text-sm placeholder:normal-case placeholder:text-term-dim read-only:opacity-60"
          />
          <button
            type="submit"
            disabled={busy}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-sm sm:px-4 font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-term-ghost/60 focus-visible:outline-none disabled:opacity-50",
              ready ? "bg-white text-term hover:bg-white/90" : "bg-term-line text-term-ink/80 hover:bg-term-line/80",
            )}
          >
            Send
            <CornerDownLeft className="hidden size-3.5 sm:block" aria-hidden="true" />
          </button>
        </form>

        {inputBytes > budget && (
          <p id="line-hint" className="mx-4 mt-2 mb-0 text-xs text-term-warn">
            This line is {inputBytes} bytes. Long lines take {(inputBytes / CPS).toFixed(0)} s on air and fade more often. Shorten it if you can.
          </p>
        )}
        {inputBytes <= budget && <p id="line-hint" className="sr-only">One line, up to 300 characters.</p>}

        <div className="px-4 pt-3.5 pb-4">
          <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-term-line">
            <div
              className={cn("h-full rounded-full transition-[width] duration-100", ratio > 0.9 ? "bg-term-warn" : "bg-term-rx")}
              style={{ width: `${ratio * 100}%` }}
            />
          </div>
          <p className="mt-2.5 flex justify-between font-mono text-xs text-term-dim">
            <span role="meter" aria-label="Reply bytes against the budget" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={settledBytes}>
              <b className="font-semibold text-term-ink tabular-nums">{bytes}</b> / {budget} bytes
            </span>
            <span>Airtime <b className="font-semibold text-term-ink tabular-nums">{(airMs / 1000).toFixed(1)}</b> s</span>
          </p>
        </div>
      </div>

      <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Example lines">
        {EXAMPLES.map((ex, i) => {
          const typo = i === EXAMPLES.length - 1;
          return (
            <li key={ex.line}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => { audio(); fill(ex.line); }}
                    aria-label={`${ex.line}. ${ex.what}`}
                    className={cn(
                      "inline-flex h-8 items-center gap-2 rounded-full border bg-card px-3.5 font-mono text-[12.5px] text-foreground shadow-xs transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                      typo && "border-dashed border-amber-400/80 bg-amber-50/60 hover:bg-amber-50",
                    )}
                  >
                    {canHover && <kbd className="font-sans text-[11px] text-muted-foreground">{i + 1}</kbd>}
                    {ex.line}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{ex.what}</TooltipContent>
              </Tooltip>
            </li>
          );
        })}
      </ul>

      <Dialog open={consentOpen} onOpenChange={setConsentOpen}>
        <DialogContent
          className="sm:max-w-md"
          onCloseAutoFocus={(e) => { e.preventDefault(); muteRef.current?.focus(); }}
        >
          <DialogHeader>
            <DialogTitle>Turn on modem sound?</DialogTitle>
            <DialogDescription>
              The page will play 1070 and 1270 Hz tones while a line goes up and the reply comes back. Keep the volume low. You can turn it off at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Keep silent</Button></DialogClose>
            <DialogClose asChild><Button onClick={confirmTones}>Turn on</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </TooltipProvider>
  );
}
