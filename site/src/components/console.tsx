// The gateway console: keys one line to /api/key, crawls it and the reply at 300 baud, plays one opt-in Bell 103 burst per reply and shows the ghost's next line. The demo variant adds a status strip, grouped examples, console commands and full screen.
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CornerDownLeft, Maximize2, Minimize2, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { GhostMark } from "@/components/ghost-mark";
import { ConsoleChecks } from "@/components/console-checks";
import { ConsoleChips } from "@/components/console-chips";
import { ConsoleStatus, type LinkState } from "@/components/console-status";
import { trapTab, useImmersive } from "@/components/console-immersive";
import { useMedia } from "@/hooks/use-media";
import { play, type Playback } from "@/lib/bell103";
import { cn } from "@/lib/utils";
import { CPS, DEFAULT_BUDGET, airSeconds, DISASTER_DAY, EXAMPLES, FIRST_LINE, GREETING, HELP_LINES, LINK_QUIPS, REPLAY, type Decision, historyLines, keyLine, localCommand, quipFor } from "@/lib/console";

type LineKind = "tx" | "unsent" | "rx" | "rx-err" | "why" | "cmd" | "local";
interface LogLine { id: number; kind: LineKind; text: string; checks?: Decision[] }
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
  cmd: "text-term-dim before:content-['$_']",
  local: "text-term-ink/85",
};
const TONE_TEXT: Record<Tone, string> = {
  idle: "text-term-ink",
  live: "text-term-warn",
  good: "text-term-rx",
  warn: "text-term-warn",
  bad: "text-term-bad",
};
const HISTORY_MAX = 50;
const BTN = "inline-flex items-center gap-1.5 rounded-md border border-term-line bg-term-2 px-2.5 py-1 font-sans text-xs whitespace-nowrap transition-colors hover:text-term-ink focus-visible:ring-2 focus-visible:ring-term-ghost/60 focus-visible:outline-none";

// The ghost bar's hint comes from the reply's own KEY: line, the corrected line the gateway names. A reply with no KEY: line names nothing, so no line is offered.
// A source that needs a key the demo lacks (ERR:NO SOURCE ... KEY NOT SET) points to a source that works.
const DEMO_FALLBACK = "HFAsk:FLASH FLOOD";
function ghostHint(reply: string, nextLine: string | null): { line: string | null; quip: string | null } {
  if (/^ERR:NO SOURCE\b/.test(reply) && /\bKEY NOT SET\b/.test(reply)) {
    return { line: DEMO_FALLBACK, quip: "This source needs a key the demo does not have. Try WX or HFAsk." };
  }
  const at = reply.indexOf(" KEY:");
  if (at < 0) return { line: null, quip: null };
  const rest = reply.slice(at + 5).trim();
  // The server strips the station's callsign from the end; accept its answer only when it is that same line.
  const line = nextLine && rest.startsWith(nextLine) ? nextLine : rest.replace(/ [A-Z0-9]{1,3}[0-9][A-Z0-9]{0,3}[A-Z]$/, "");
  return { line: line || null, quip: null };
}

export function Console({ variant = "home" }: { variant?: "home" | "demo" }) {
  const demo = variant === "demo";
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
  const [fullSound, setFullSound] = useState(false); // false: a short burst of each reply; true: the whole reply
  const [consentOpen, setConsentOpen] = useState(false);
  const [link, setLink] = useState<LinkState>("idle");
  const [callsign, setCallsign] = useState<string | null>(null);
  const [lastAir, setLastAir] = useState<number | null>(null);
  const [chipsOpen, setChipsOpen] = useState(true);
  const { full, height, enter, exit } = useImmersive();
  const fullBtnRef = useRef<HTMLButtonElement>(null);
  const sentRef = useRef<string[]>([]);
  const recallRef = useRef(-1); // index into sentRef while arrowing through history, -1 when not recalling
  const draftRef = useRef("");

  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const muteRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<string | null>(FIRST_LINE);
  const filledRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const tonesRef = useRef(false); // sound is opt-in: nothing plays until the operator turns tones on
  const fullSoundRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const playRef = useRef<Playback | null>(null);
  const idRef = useRef(1);
  const rootRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef(0); // id of the running replay; 0 when none, so any interaction ends it by zeroing this
  const replayedRef = useRef(false);
  const [replaying, setReplaying] = useState(false);
  const [scripting, setScripting] = useState(false);
  const scriptRef = useRef(0); // id of the running Disaster day script; 0 when none
  const lastRef = useRef<"ok" | "ghost" | "lost" | "fail">("ok"); // how the last keyed line ended, read by the script

  const wasFull = useRef(false);
  useEffect(() => {
    if (full) { setChipsOpen(false); inputRef.current?.focus({ preventScroll: true }); }
    else if (wasFull.current) fullBtnRef.current?.focus({ preventScroll: true });
    wasFull.current = full;
  }, [full]);

  useEffect(() => {
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, full]);

  // The context is created on a user gesture, only after the operator turned Sound on.
  const audio = useCallback((): AudioContext | null => {
    if (!tonesRef.current) return null;
    ctxRef.current ??= new AudioContext();
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    return ctxRef.current;
  }, []);
  const stopSound = useCallback(() => {
    playRef.current?.stop();
    playRef.current = null;
  }, []);
  // One Bell 103 answer-pair burst for a reply. Does nothing while Sound is off.
  const sound = useCallback((reply: string) => {
    const c = audio();
    if (!c || !reply) return;
    stopSound();
    playRef.current = play(c, reply, { pair: "answer", short: !fullSoundRef.current });
  }, [audio, stopSound]);
  useEffect(() => () => {
    playRef.current?.stop();
    void ctxRef.current?.close();
    ctxRef.current = null;
  }, []);

  const addLine = (kind: LineKind, text: string): number => {
    const id = idRef.current++;
    setLines((ls) => [...ls, { id, kind, text }]);
    return id;
  };
  const addChecks = (checks: Decision[]) => setLines((ls) => [...ls, { id: idRef.current++, kind: "why", text: "", checks }]);
  const patchLine = (id: number, patch: Partial<LogLine>) =>
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  // Types text onto the log at the link rate (CPS characters a second).
  const crawl = async (id: number, text: string, opts: { live?: () => boolean; onBytes?: (n: number) => void } = {}) => {
    if (reduced) { patchLine(id, { text }); return; }
    let shown = "";
    let n = 0;
    for (const ch of text) {
      if (opts.live && !opts.live()) return;
      shown += ch;
      patchLine(id, { text: shown });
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
      await crawl(id, text, { live, onBytes });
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

  // HELP, CLEAR and HISTORY run here and never reach the gateway.
  const runLocal = (cmd: "help" | "clear" | "history", line: string) => {
    setValue("");
    recallRef.current = -1;
    if (cmd === "clear") {
      stopSound();
      setLines([]);
      setAnnounce("Log cleared.");
      return;
    }
    const out = cmd === "help" ? HELP_LINES : historyLines(sentRef.current);
    const base = idRef.current;
    idRef.current += out.length + 1;
    setLines((ls) => [...ls, { id: base, kind: "cmd", text: line }, ...out.map((text, i) => ({ id: base + 1 + i, kind: "local" as const, text }))]);
    setAnnounce(cmd === "help" ? "Help listed in the log." : "History listed in the log.");
  };

  const key = async (raw: string) => {
    const line = raw.trim();
    if (!line || busyRef.current) return;
    stopReplay();
    stopSound();
    const cmd = localCommand(line);
    if (cmd) return runLocal(cmd, line);
    sentRef.current = [...sentRef.current.filter((l) => l !== line), line].slice(-HISTORY_MAX);
    recallRef.current = -1;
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
    setLink("tx");
    const tx = addLine("tx", "");

    const outcome = await keyLine(line);
    if (outcome.kind !== "result") {
      lastRef.current = "fail";
      setLink(outcome.kind === "offline" ? "drop" : "idle");
      patchLine(tx, { kind: "unsent" });
      await crawl(tx, line);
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

    lastRef.current = data.status !== "ok" ? "lost" : data.ghost ? "ghost" : "ok";
    if (data.status === "lost-up") {
      setLink("drop");
      setLastAir(data.up.ms);
      setState({ text: "Lost going up", tone: "bad" });
      showGhost("Your line was lost on the way up. It never reached the gateway.", data.nextLine, LINK_QUIPS["lost-up"]);
      return finish();
    }
    if (data.status === "cut-up") {
      setLink("fade");
      setLastAir(data.up.ms);
      setState({ text: "Cut by a fade", tone: "warn" });
      showGhost("A fade cut your line mid-send. It never reached the gateway.", data.nextLine, LINK_QUIPS["cut-up"]);
      return finish();
    }

    setState({ text: "Awaiting reply", tone: "live" });
    if (!reduced) await sleep(600);
    setState({ text: "Receiving", tone: "live" });
    setLink("rx");
    if (data.budget) setBudget(data.budget);
    if (data.callsign) setCallsign(data.callsign);
    if (data.reply) {
      const rx = addLine(data.ghost ? "rx-err" : "rx", "");
      sound(data.reply);
      await crawl(rx, data.reply, { onBytes: setBytes });
    }
    if (data.decisions.length) addChecks(data.decisions);
    setAirMs(data.up.ms + data.down.ms);
    setBytes(data.down.bytes);
    setSettledBytes(data.down.bytes);
    setLastAir(data.up.ms + data.down.ms);
    setLink(data.status === "lost-down" ? (data.reply ? "fade" : "drop") : "idle");
    if (data.adaption === "used") addLine("why", "A model step wrote part of this reply.");
    else if (data.adaption === "capped") addLine("why", "Model steps are capped right now, try again later. This reply came from plain code.");

    if (data.status === "lost-down") {
      setState(data.reply ? { text: "Reply faded", tone: "warn" } : { text: "Reply lost", tone: "bad" });
      showGhost("The reply faded out on the way down.", data.nextLine, LINK_QUIPS["lost-down"]);
    } else if (data.ghost) {
      setState({ text: "Rejected, see ghost line", tone: "warn" });
      const hint = ghostHint(data.reply, data.nextLine);
      showGhost(null, hint.line, hint.quip ?? quipFor(data.reply));
    } else {
      setState({ text: "Reply received", tone: "good" });
      setAnnounce(`Reply: ${data.reply}`);
    }
    finish();
  };

  const fill = (text: string) => {
    if (scriptRef.current) return;
    stopReplay();
    recallRef.current = -1;
    setValue(text);
    inputRef.current?.focus({ preventScroll: true });
  };

  // Disaster day: keys five scripted lines to the real gateway through key(). A line the link loses is keyed again, up to three tries.
  const stopScript = () => {
    if (!scriptRef.current) return;
    scriptRef.current = 0;
    setScripting(false);
    setValue("");
  };
  const playScript = async () => {
    if (scriptRef.current) return stopScript();
    if (busyRef.current) return;
    stopReplay();
    const mine = (scriptRef.current = Date.now());
    const live = () => scriptRef.current === mine;
    const wait = async (ms: number) => { await sleep(reduced ? Math.min(ms, 200) : ms); return live(); };
    const waitIdle = async () => { while (busyRef.current) { if (!(await wait(100))) return false; } return live(); };
    const typeIn = async (text: string) => {
      for (let i = 1; i <= text.length; i++) {
        if (reduced) { setValue(text); break; }
        setValue(text.slice(0, i));
        if (!(await wait(28))) return false;
      }
      return live();
    };
    setScripting(true);
    setLines([]);
    setAnnounce("Disaster day started.");
    addLine("why", DISASTER_DAY.intro);
    for (const [i, step] of DISASTER_DAY.steps.entries()) {
      if (!(await wait(900))) return;
      addLine("why", `${i + 1} of ${DISASTER_DAY.steps.length}. ${step.note}`);
      for (let attempt = 1; attempt <= 3; attempt++) {
        if (!(await wait(500)) || !(await typeIn(step.line))) return;
        await wait(300);
        await key(step.line);
        if (!(await waitIdle())) return;
        if (lastRef.current === "ok" || lastRef.current === "ghost") break;
        if (!(await wait(900))) return;
        addLine("why", "The link lost that line. The script keys it again.");
      }
      if (step.recover && lastRef.current === "ghost" && nextRef.current) {
        const fixed = nextRef.current;
        if (!(await wait(1500))) return;
        addLine("why", "Tab accepts the ghost's line.");
        setValue(fixed);
        if (!(await wait(1200))) return;
        await key(fixed);
        if (!(await waitIdle())) return;
      }
    }
    if (!live()) return;
    addLine("why", DISASTER_DAY.outro);
    scriptRef.current = 0;
    setScripting(false);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current || scriptRef.current) return;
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
    if (busyRef.current || scriptRef.current) return;
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && sentRef.current.length) {
      e.preventDefault();
      const sent = sentRef.current;
      if (e.key === "ArrowUp") {
        if (recallRef.current === -1) draftRef.current = value;
        recallRef.current = Math.min(sent.length - 1, recallRef.current + 1);
      } else {
        recallRef.current = Math.max(-1, recallRef.current - 1);
      }
      setValue(recallRef.current === -1 ? draftRef.current : sent[sent.length - 1 - recallRef.current] ?? "");
      return;
    }
    const next = nextRef.current;
    if (e.key === "Tab" && !e.shiftKey && next && !value && filledRef.current !== next) {
      filledRef.current = next;
      e.preventDefault();
      fill(next);
    }
    if (!demo && !value && /^[1-5]$/.test(e.key)) {
      e.preventDefault();
      const ex = EXAMPLES[Number(e.key) - 1];
      if (ex) fill(ex.line);
    }
  };

  // Sound is opt-in: turning tones on asks first, turning them off does not.
  const onSoundClick = () => {
    if (tonesRef.current) { tonesRef.current = false; setTones(false); stopSound(); return; }
    setConsentOpen(true);
  };
  const confirmTones = () => {
    tonesRef.current = true;
    setTones(true);
    audio();
  };

  const toggleFullSound = () => {
    fullSoundRef.current = !fullSoundRef.current;
    setFullSound(fullSoundRef.current);
  };

  const ratio = Math.min(1, bytes / budget);
  const inputBytes = utf8.encode(value).length;
  const ready = value.trim().length > 0 && !busy && !scripting;

  return (
    <TooltipProvider delayDuration={300}>
    <div
      ref={rootRef}
      className={full ? "fixed inset-0 z-40 flex flex-col bg-term text-term-ink" : "mx-auto w-full max-w-[880px]"}
      style={full && height ? { height } : undefined}
      role={full ? "region" : undefined}
      aria-label={full ? "Full screen console" : undefined}
      onKeyDown={full ? (e) => { if (!e.defaultPrevented) trapTab(e, rootRef.current); } : undefined}
    >
      <div
        className={cn(
          "bg-term text-term-ink",
          full
            ? "mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col pb-[env(safe-area-inset-bottom)]"
            : "overflow-hidden rounded-xl shadow-[0_24px_48px_-28px_oklch(0.2_0.02_160/0.5)] ring-1 ring-term-line",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-term-line px-4 py-3 text-[13px]">
          <p className="min-w-0 font-medium">
            <span role="status" className={cn("block truncate transition-colors", TONE_TEXT[state.tone])}>{state.text}</span>
          </p>
          <div className="flex items-center gap-2 font-mono text-xs text-term-dim sm:gap-3">
            {!demo && <span className="hidden sm:inline">7.070 MHz</span>}
            {!demo && <span className="hidden min-[420px]:inline">300 baud</span>}
            {demo && full && (
              <button type="button" onClick={() => setChipsOpen((o) => !o)} aria-expanded={chipsOpen} aria-controls="console-examples" className={BTN}>
                Examples
              </button>
            )}
            {demo && (
              <button ref={fullBtnRef} type="button" onClick={full ? exit : enter} className={BTN}>
                {full ? <Minimize2 className="size-3.5" aria-hidden="true" /> : <Maximize2 className="size-3.5" aria-hidden="true" />}
                {full ? <>Exit<span className="hidden text-term-dim sm:inline"> (Esc)</span></> : "Full screen"}
              </button>
            )}
            {tones && (
              <button type="button" onClick={toggleFullSound} aria-pressed={fullSound} title="Off: a short burst of each reply. On: the whole reply, up to 8.5 s at 256 bytes." className={cn(BTN, fullSound && "border-term-dim/50 text-term-ink")}>
                Full reply
              </button>
            )}
            <button
              ref={muteRef}
              type="button"
              onClick={onSoundClick}
              aria-pressed={tones}
              aria-label={`Sound ${tones ? "on" : "off"}`}
              title={`Sound ${tones ? "on" : "off"}. Click to turn it ${tones ? "off" : "on"}.`}
              className={cn(BTN, tones && "border-term-dim/50 text-term-ink")}
            >
              {tones ? <Volume2 className="size-3.5" aria-hidden="true" /> : <VolumeX className="size-3.5" aria-hidden="true" />}
              <span className={demo ? "max-sm:sr-only" : undefined}>Sound {tones ? "on" : "off"}</span>
            </button>
          </div>
        </div>

        {demo && <ConsoleStatus link={link} budget={budget} callsign={callsign} airMs={lastAir} />}

        {demo && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-term-line px-4 py-2.5 text-[13px]">
            <p className="m-0 min-w-0 flex-1 basis-56 text-term-dim">{scripting ? "Disaster day is running. Stop it to type your own line." : "Disaster day: five lines, one of them a mistake, keyed to the live gateway."}</p>
            <button type="button" onClick={() => void playScript()} disabled={busy && !scripting} className={cn(BTN, "text-term-ink")}>
              {scripting ? "Stop" : "Run Disaster day"}
            </button>
          </div>
        )}

        <div
          ref={screenRef}
          role="log"
          aria-live="off"
          aria-label={replaying ? "Link log, a recorded replay" : "Link log"}
          tabIndex={0}
          className={cn(
            "overflow-y-auto px-5 py-4 font-mono text-[13.5px] leading-[1.7] break-words focus-visible:ring-2 focus-visible:ring-term-ghost/40 focus-visible:outline-none focus-visible:ring-inset sm:text-sm",
            full ? "min-h-0 flex-1" : demo ? "h-[260px] sm:h-[320px]" : "h-[200px] sm:h-[220px]",
          )}
        >
          {lines.map((l) => l.checks ? (
            <ConsoleChecks key={l.id} id={l.id} decisions={l.checks} wide={wide} />
          ) : (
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

        <form onSubmit={onSubmit} autoComplete="off" className="mx-3 flex shrink-0 items-center gap-2.5 rounded-xl border border-term-line bg-term-2 py-1.5 pr-1.5 pl-4 transition-colors focus-within:border-term-ghost focus-within:ring-2 focus-within:ring-term-ghost">
          <label htmlFor={LINE_INPUT_ID} className="sr-only">Line to key</label>
          <span aria-hidden="true" className="font-mono text-term-dim">&gt;</span>
          <input
            id={LINE_INPUT_ID}
            ref={inputRef}
            value={value}
            onFocus={stopReplay}
            onChange={(e) => { stopReplay(); setValue(e.target.value); }}
            onKeyDown={onKeyDown}
            readOnly={busy || scripting}
            aria-busy={busy}
            aria-describedby="line-hint"
            type="text"
            maxLength={300}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            enterKeyHint="send"
            placeholder={demo ? (wide ? "Type a line, or HELP" : "Type a line, or HELP") : wide ? "Type one line, or pick one below" : "Type one line"}
            className="min-w-0 flex-1 bg-transparent py-2 font-mono text-[16px] sm:text-[15px] text-term-ink outline-none placeholder:font-sans placeholder:text-[13.5px] sm:placeholder:text-sm placeholder:normal-case placeholder:text-term-dim read-only:opacity-60"
          />
          <button
            type="submit"
            disabled={busy || scripting}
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
            This line is {inputBytes} bytes. Long lines take {airSeconds(inputBytes).toFixed(0)} s on air and fade more often. Shorten it if you can.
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

        {demo && full && chipsOpen && (
          <div id="console-examples" className="mx-3 mb-3 max-h-[34vh] shrink-0 overflow-y-auto">
            <ConsoleChips dense onPick={(line) => { audio(); fill(line); if (!wide) setChipsOpen(false); }} />
          </div>
        )}
      </div>

      {demo && !full && (
        <div className="mt-5">
          <ConsoleChips onPick={(line) => { audio(); fill(line); }} />
        </div>
      )}

      {!demo && <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Example lines">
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
                      typo && "border-dashed border-amber-400/80 bg-amber-50/60 hover:bg-amber-50 dark:bg-amber-400/10 dark:hover:bg-amber-400/20",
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
      </ul>}

      <Dialog open={consentOpen} onOpenChange={setConsentOpen}>
        <DialogContent
          className="sm:max-w-md"
          onCloseAutoFocus={(e) => { e.preventDefault(); muteRef.current?.focus(); }}
        >
          <DialogHeader>
            <DialogTitle>Turn on modem sound?</DialogTitle>
            <DialogDescription>
              The page will play one Bell 103 modem burst (2025 and 2225 Hz) when a reply arrives. It is short by default; Full reply plays the whole reply. Keep the volume low. Nothing plays until you turn this on, and you can turn it off at any time.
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
