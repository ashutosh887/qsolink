// The radio room: the whole /demo screen. A "Start here" strip, the line builder, the 300-baud log with the ghost line, and a rail that says what the last reply meant. Every reply comes from POST /api/key.
import { memo, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowDown, HelpCircle, Maximize2, Minimize2, Volume2, VolumeX, Waves } from "lucide-react";
import { GhostMark } from "@/components/ghost-mark";
import { ConsoleChips } from "@/components/console-chips";
import { DemoInfo } from "@/components/demo-info";
import { trapTab, useImmersive, useInertBackground } from "@/components/console-immersive";
import { Composer, FOCUS } from "@/components/composer";
import { DemoRail, type Link } from "@/components/demo-rail";
import { MissionStrip } from "@/components/missions";
import { SoundConsent, useSound } from "@/components/radio-room-sound";
import { useMedia } from "@/hooks/use-media";
import { ghostHint } from "@/lib/compose";
import { CPS, DEFAULT_BUDGET, DISASTER_DAY, GREETING, HELP_LINES, LINK_QUIPS, airSeconds, historyLines, isLinkFailure, isNoKeyReply, keyLine, localCommand, quipFor, type Decision, type KeyResult } from "@/lib/console";
import { explain, type Meaning } from "@/lib/explain";
import { advance, fold, START as NO_PROGRESS } from "@/lib/missions";
import { FADED_NOTE, shouldKeyAgain } from "@/lib/first-send";
import { addToSession, loadSession, toExchange } from "@/lib/session";
import { cn } from "@/lib/utils";

type LineKind = "tx" | "unsent" | "rx" | "rx-err" | "why" | "cmd" | "local";
interface LogLine { id: number; kind: LineKind; text: string }
type Tone = "idle" | "live" | "good" | "warn" | "bad";
interface Guide { quip: string; line: string | null; scared: number }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const utf8 = new TextEncoder();
const HISTORY_MAX = 50;
const LOG_MAX = 200;
const capLog = (ls: LogLine[]): LogLine[] => (ls.length > LOG_MAX ? ls.slice(-LOG_MAX) : ls);
const START: LogLine[] = [{ id: 0, kind: "why", text: "Standing by on 7.070 MHz. Pick a mission above, build a line, or type a whole line below." }];

const LINE_STYLE: Record<LineKind, string> = {
  tx: "text-term-ink before:content-['>_'] before:text-term-dim",
  unsent: "text-term-dim line-through before:content-['>_'] before:text-term-dim",
  rx: "text-term-rx before:content-['<_'] before:text-term-dim",
  "rx-err": "text-term-warn before:content-['<_'] before:text-term-dim",
  why: "text-term-dim",
  cmd: "text-term-dim before:content-['$_']",
  local: "text-term-ink/85",
};
const TONE_TEXT: Record<Tone, string> = { idle: "text-term-ink", live: "text-term-warn", good: "text-term-rx", warn: "text-term-warn", bad: "text-term-bad" };

// One log row. Memoised so the characters crawling onto the last line do not re-render the lines above it.
const Row = memo(function Row({ kind, text }: { kind: LineKind; text: string }) {
  return <p className={cn("m-0 whitespace-pre-wrap", LINE_STYLE[kind])}>{text}</p>;
});

const BTN = cn("inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md border border-term-line bg-term-2 px-3 font-sans text-[13px] whitespace-nowrap text-term-ink transition-colors hover:bg-term-line aria-disabled:opacity-50 lg:min-h-9 lg:min-w-0", FOCUS);
const ICON_LABEL = "max-lg:sr-only";

// The Position tab's one-line note, read from the last POS reply this visit. Null until one came back.
function posNote(reply: string | null): string | null {
  if (!reply) return null;
  if (isNoKeyReply(reply)) return "The last POS reply said this gateway has no aprs.fi key set, so POS answers with a ghost line here.";
  if (reply.startsWith("ERR:")) return `The last POS reply was a ghost line: ${reply.replace(/ KEY:.*$/, "")}.`;
  return "The last POS reply came back with a position from aprs.fi.";
}

export function RadioRoom() {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const desktop = useMedia("(min-width: 1024px)");
  const finePointer = useMedia("(pointer: fine)");
  const { full, height, enter, exit } = useImmersive();
  const sound = useSound();

  const [lines, setLines] = useState<LogLine[]>(START);
  const [state, setState] = useState<{ text: string; tone: Tone }>({ text: "Standing by", tone: "idle" });
  const [guide, setGuide] = useState<Guide | null>({ quip: GREETING, line: null, scared: 0 });
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [scripting, setScripting] = useState(false);
  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  const [bytes, setBytes] = useState(0);
  const [settled, setSettled] = useState(0);
  const [airMs, setAirMs] = useState<number | null>(null);
  const [link, setLink] = useState<Link>("idle");
  const [callsign, setCallsign] = useState<string | null>(null);
  const [checks, setChecks] = useState<Decision[]>([]);
  const [meaning, setMeaning] = useState<{ m: Meaning; line: string; reply: string } | null>(null);
  const [progress, setProgress] = useState(NO_PROGRESS);
  const [announce, setAnnounce] = useState("");
  const [noKey, setNoKey] = useState(false);
  const [posReply, setPosReply] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const logBoxRef = useRef<HTMLDivElement>(null);
  const rawRef = useRef<HTMLInputElement>(null);
  const fullBtnRef = useRef<HTMLButtonElement>(null);
  const soundBtnRef = useRef<HTMLButtonElement>(null);
  const wasFull = useRef(false);
  const busyRef = useRef(false);
  const idRef = useRef(1);
  const nextRef = useRef<string | null>(null);
  const filledRef = useRef<string | null>(null);
  const sentRef = useRef<string[]>([]);
  const recallRef = useRef(-1);
  const draftRef = useRef("");
  const scriptRef = useRef(0);
  const lastRef = useRef<"ok" | "ghost" | "lost" | "fail">("ok");
  const failRef = useRef<"limited" | "offline" | "timeout" | "error">("offline");
  const guidedRef = useRef<string | null>(null);
  const stepsRef = useRef(0);

  // Lines keyed on the home page carry over: they join the log, the recall list and the mission progress.
  const carried = useRef(false);
  useEffect(() => {
    const load = () => {
    if (carried.current) return;
    carried.current = true;
    const earlier = loadSession();
    if (!earlier.length) return;
    const rows: LogLine[] = [{ id: idRef.current++, kind: "why", text: `Carried over from earlier in this visit: ${earlier.length} ${earlier.length === 1 ? "line" : "lines"}.` }];
    for (const e of earlier) {
      rows.push({ id: idRef.current++, kind: "tx", text: e.line });
      rows.push(e.reply ? { id: idRef.current++, kind: e.ghost ? "rx-err" : "rx", text: e.reply } : { id: idRef.current++, kind: "why", text: "The link lost this one." });
    }
    setLines((ls) => capLog([...ls, ...rows]));
    sentRef.current = earlier.map((e) => e.line).slice(-HISTORY_MAX);
    setProgress(fold(earlier));
    const last = earlier[earlier.length - 1]!;
    setMeaning({ m: explain(last), line: last.line, reply: last.reply });
    const pos = [...earlier].reverse().find((e) => /^POS:/.test(e.line) && e.reply);
    if (pos) { setPosReply(pos.reply); setNoKey(isNoKeyReply(pos.reply)); }
    setChecks(last.decisions);
    setCallsign(last.callsign);
    setGuide({ quip: "Welcome back. Your earlier lines are in the log. Keep going with the next mission.", line: null, scared: 0 });
    };
    // A prerendered page mounts before the visitor arrives; read the session once they do.
    if ((document as Document & { prerendering?: boolean }).prerendering) { document.addEventListener("prerenderingchange", load, { once: true }); return () => document.removeEventListener("prerenderingchange", load); }
    load();
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, full]);

  useEffect(() => {
    if (full) (finePointer ? rawRef : fullBtnRef).current?.focus({ preventScroll: true });
    else if (wasFull.current) fullBtnRef.current?.focus({ preventScroll: true });
    wasFull.current = full;
  }, [full, finePointer]);

  const addLine = (kind: LineKind, text: string): number => {
    const id = idRef.current++;
    setLines((ls) => capLog([...ls, { id, kind, text }]));
    return id;
  };
  // The line being typed is nearly always the last one, so look there first.
  const patchLine = (id: number, patch: Partial<LogLine>) => setLines((ls) => {
    const at = ls[ls.length - 1]?.id === id ? ls.length - 1 : ls.findIndex((l) => l.id === id);
    if (at < 0) return ls;
    const next = ls.slice();
    next[at] = { ...ls[at]!, ...patch };
    return next;
  });

  // Types text onto the log at the link rate, CPS characters a second. Under reduced motion it appears at once.
  const crawl = async (id: number, text: string, onBytes?: (n: number) => void) => {
    if (reduced) { patchLine(id, { text }); onBytes?.(utf8.encode(text).length); return; }
    let shown = "";
    let n = 0;
    for (const ch of text) {
      shown += ch;
      patchLine(id, { text: shown });
      n += utf8.encode(ch).length;
      onBytes?.(n);
      await sleep(1000 / CPS);
    }
  };

  // `say` is the one sentence a screen reader hears for this exchange.
  const showGhost = (why: string | null, line: string | null, quip: string, say: string) => {
    if (why) addLine("why", why);
    nextRef.current = line;
    filledRef.current = null;
    setGuide((g) => ({ quip, line, scared: (g?.scared ?? 0) + 1 }));
    setAnnounce(line ? `${say} Next line to key is ready.` : say);
  };

  const runLocal = (cmd: "help" | "clear" | "history", line: string) => {
    setRaw("");
    recallRef.current = -1;
    if (cmd === "clear") { setLines([]); setAnnounce("Log cleared."); return; }
    const out = cmd === "help" ? HELP_LINES : historyLines(sentRef.current);
    const base = idRef.current;
    idRef.current += out.length + 1;
    setLines((ls) => capLog([...ls, { id: base, kind: "cmd", text: line }, ...out.map((text, i) => ({ id: base + 1 + i, kind: "local" as const, text }))]));
    setAnnounce(cmd === "help" ? "Help listed in the log." : "History listed in the log.");
  };

  const finish = () => {
    busyRef.current = false;
    setBusy(false);
    // If focus fell to the page during the send, put it back on the line box, for every kind of pointer.
    if (!scriptRef.current && (!document.activeElement || document.activeElement === document.body)) rawRef.current?.focus({ preventScroll: true });
  };

  // Keys one line, or runs a local command. The room stays locked until the exchange ends, even if it throws.
  const key = async (input: string, script = false) => {
    const line = input.trim();
    if (!line || busyRef.current) return;
    const cmd = localCommand(line);
    if (cmd) return runLocal(cmd, line);
    // A Disaster day line, or a line loaded by a mission button (once), counts as guided.
    const guided = script || guidedRef.current === line;
    guidedRef.current = null;
    busyRef.current = true;
    setBusy(true);
    try {
      await transmit(line, 0, guided);
    } catch {
      setState({ text: "Page error", tone: "bad" });
      addLine("why", "Something went wrong in this page. Key the line again.");
    } finally {
      finish();
    }
  };

  // One exchange, start to finish. `attempt` counts the automatic re-keys already made for this line.
  const transmit = async (line: string, attempt: number, guided: boolean): Promise<void> => {
    if (!desktop && !full) logBoxRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    sentRef.current = [...sentRef.current.filter((l) => l !== line), line].slice(-HISTORY_MAX);
    recallRef.current = -1;
    nextRef.current = null;
    setAirMs(null);
    setBytes(0);
    setSettled(0);
    setChecks([]);
    setRaw("");
    setGuide(null);
    setAnnounce("");
    sound.stop();
    setState({ text: attempt ? "Keying again" : "Sending", tone: "live" });
    setLink("transmitting");
    const tx = addLine("tx", "");

    const outcome = await keyLine(line);
    if (outcome.kind !== "result") {
      lastRef.current = "fail";
      failRef.current = outcome.kind;
      setLink(outcome.kind === "offline" || outcome.kind === "timeout" ? "drop" : "idle");
      patchLine(tx, { kind: "unsent" });
      await crawl(tx, line);
      if (outcome.kind === "limited") {
        setState({ text: "Refused", tone: "bad" });
        showGhost(`Not sent. ${outcome.error ?? "The gateway is taking no more lines this minute."}`, line, LINK_QUIPS.limited, "The gateway is taking no more lines this minute.");
      } else if (outcome.kind === "timeout") {
        setState({ text: "Gateway too slow", tone: "bad" });
        showGhost("Not sent. The gateway took longer than 15 seconds to answer.", line, LINK_QUIPS.offline, "The gateway took too long to answer.");
      } else if (outcome.kind === "offline") {
        setState({ text: "Gateway offline", tone: "bad" });
        const off = typeof navigator !== "undefined" && navigator.onLine === false;
        showGhost(off ? "Not sent. This device has no connection." : "Not sent. The gateway did not answer.", line, off ? "No connection from here. Reconnect, then key the same line." : LINK_QUIPS.offline, off ? "This device has no connection." : "The gateway did not answer.");
      } else {
        const theirs = /^(server error|HTTP 5)/.test(outcome.error);
        setState({ text: "Refused", tone: "bad" });
        showGhost(`Not sent. The gateway returned an error: ${outcome.error}.`, theirs ? line : "WX:97035", theirs ? "The gateway hit an error on its side. Key the same line again." : LINK_QUIPS.error, "The gateway returned an error.");
      }
      return;
    }

    const data = outcome.result;
    await crawl(tx, data.status === "cut-up" ? line.slice(0, data.up.bytes) : line);
    setAirMs(data.up.ms);

    // The link spoiled it and this line may be keyed again by itself: one lost line, one short note, then a real second exchange. Nothing is invented.
    if (shouldKeyAgain(data, attempt, guided)) {
      lastRef.current = "lost";
      setLink(data.status === "ok" ? "fade" : "drop");
      patchLine(tx, { kind: "unsent" });
      addLine("why", FADED_NOTE);
      if (!reduced) await sleep(700);
      return transmit(line, attempt + 1, guided);
    }
    record(line, data);

    lastRef.current = data.status !== "ok" ? "lost" : data.ghost ? "ghost" : "ok";
    if (data.status === "lost-up") {
      setLink("drop");
      setState({ text: "Lost going up", tone: "bad" });
      patchLine(tx, { kind: "unsent" });
      showGhost("Lost on the way up. The gateway never heard it.", data.nextLine ?? line, LINK_QUIPS.again, "Your line was lost on the way up.");
      return;
    }
    if (data.status === "cut-up") {
      setLink("fade");
      setState({ text: "Cut by a fade", tone: "warn" });
      showGhost("A fade cut the line mid-send. The gateway did not act on it.", data.nextLine ?? line, LINK_QUIPS.again, "A fade cut your line mid-send.");
      return;
    }

    setState({ text: "Awaiting reply", tone: "live" });
    if (!reduced) await sleep(600);
    setState({ text: "Receiving", tone: "live" });
    setLink("receiving");
    if (data.budget) setBudget(data.budget);
    if (data.callsign) setCallsign(data.callsign);
    if (/^POS:/i.test(line) && data.reply) { setNoKey(isNoKeyReply(data.reply)); setPosReply(data.reply); }
    if (data.reply) {
      sound.burst(data.reply);
      const rx = addLine(data.ghost ? "rx-err" : "rx", "");
      await crawl(rx, data.reply, setBytes);
    }
    setChecks(data.decisions);
    setAirMs(data.up.ms + data.down.ms);
    setBytes(data.down.bytes);
    setSettled(data.down.bytes);
    setLink(data.status === "lost-down" ? (data.reply ? "fade" : "drop") : "idle");
    if (data.adaption === "used") addLine("why", "A model step wrote part of this reply.");
    else if (data.adaption === "capped") addLine("why", "The model-step limit for this hour is used up, so plain code wrote this reply.");

    if (data.status === "lost-down") {
      setState(data.reply ? { text: "Reply faded", tone: "warn" } : { text: "Reply lost", tone: "bad" });
      showGhost(data.reply ? null : "Lost on the way down. The gateway answered, but the band dropped it.", data.nextLine ?? line, LINK_QUIPS.again, "The reply faded out on the way down.");
    } else if (data.ghost) {
      setState({ text: "Rejected, see ghost line", tone: "warn" });
      const hint = ghostHint(data.reply, data.nextLine);
      showGhost(null, hint.line, hint.quip ?? (isLinkFailure(data) ? LINK_QUIPS.again : quipFor(data.reply)), explain(toExchange(line, data)).title);
    } else {
      setState({ text: "Reply received", tone: "good" });
      setGuide({ quip: "Reply received. Pick the next mission, or key a mistake on purpose and watch the ghost line.", line: null, scared: 0 });
      setAnnounce(explain(toExchange(line, data)).title);
    }
  };

  // Every exchange that reached the link joins the shared session, the missions and the plain-English rail.
  const record = (line: string, data: KeyResult) => {
    const ex = toExchange(line, data);
    addToSession(ex);
    setProgress((p) => advance(p, line, data));
    setMeaning({ m: explain(ex), line, reply: ex.reply });
  };

  const loadGuided = (text: string) => { if (scriptRef.current) return; guidedRef.current = text; fillRaw(text); };
  const fillRaw = (text: string) => {
    if (scriptRef.current) return;
    recallRef.current = -1;
    setRaw(text);
    rawRef.current?.focus({ preventScroll: true });
  };

  const stopScript = () => { scriptRef.current = 0; setScripting(false); setRaw(""); };
  // Disaster day: five scripted lines keyed to the real gateway. A line the link loses is keyed again, up to twice.
  const playScript = async () => {
    if (scriptRef.current) {
      stopScript();
      const n = stepsRef.current;
      // A line already on the link finishes first, so the stop note is the last line in the log.
      while (busyRef.current) await sleep(100);
      addLine("why", `Stopped after ${n} of ${DISASTER_DAY.steps.length} lines.`);
      setAnnounce(`Disaster day stopped after ${n} of ${DISASTER_DAY.steps.length} lines.`);
      return;
    }
    if (busyRef.current) return;
    const mine = (scriptRef.current = Date.now());
    const live = () => scriptRef.current === mine;
    const wait = async (ms: number) => { await sleep(reduced ? Math.min(ms, 200) : ms); return live(); };
    const waitIdle = async () => { while (busyRef.current) { if (!(await wait(100))) return false; } return live(); };
    const typeIn = async (text: string) => {
      for (let i = 1; i <= text.length; i++) {
        if (reduced) { setRaw(text); break; }
        setRaw(text.slice(0, i));
        if (!(await wait(28))) return false;
      }
      return live();
    };
    stepsRef.current = 0;
    setScripting(true);
    setLines([]);
    setAnnounce("Disaster day started.");
    addLine("why", DISASTER_DAY.intro);
    if (!desktop && !full) logBoxRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    for (const [i, step] of DISASTER_DAY.steps.entries()) {
      if (!(await wait(900))) return;
      addLine("why", `${i + 1} of ${DISASTER_DAY.steps.length}. ${step.note}`);
      // Guided: the room itself keys a line the link spoils again, up to twice, with one note.
      if (!(await wait(500)) || !(await typeIn(step.line))) return;
      if (!(await wait(300))) return;
      await key(step.line, true);
      if (!(await waitIdle())) return;
      if (lastRef.current === "fail") {
        stopScript();
        const why = failRef.current === "limited" ? "The gateway is taking no more lines this minute. Run it again in a minute." : "The gateway did not take that line. Run it again when it answers.";
        addLine("why", `Disaster day stopped. ${why}`);
        setAnnounce("Disaster day stopped. The gateway did not take the line.");
        return;
      }
      if (step.recover && lastRef.current === "ghost" && nextRef.current) {
        const fixed = nextRef.current;
        if (!(await wait(1500))) return;
        addLine("why", "Tab accepts the ghost's line.");
        setRaw(fixed);
        if (!(await wait(1200))) return;
        await key(fixed);
        if (!(await waitIdle())) return;
      }
      stepsRef.current = i + 1;
    }
    if (!live()) return;
    addLine("why", DISASTER_DAY.outro);
    scriptRef.current = 0;
    setScripting(false);
  };

  const onRawSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || scripting) return;
    if (!raw.trim()) {
      if (nextRef.current) return fillRaw(nextRef.current);
      addLine("why", "Nothing to send. Type one line, or use the builder.");
      return;
    }
    void key(raw);
  };
  const onRawKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (busyRef.current || scriptRef.current) return;
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && sentRef.current.length) {
      e.preventDefault();
      const sent = sentRef.current;
      if (e.key === "ArrowUp") {
        if (recallRef.current === -1) draftRef.current = raw;
        recallRef.current = Math.min(sent.length - 1, recallRef.current + 1);
      } else {
        recallRef.current = Math.max(-1, recallRef.current - 1);
      }
      setRaw(recallRef.current === -1 ? draftRef.current : sent[sent.length - 1 - recallRef.current] ?? "");
      return;
    }
    const next = nextRef.current;
    if (e.key === "Tab" && !e.shiftKey && next && !raw && filledRef.current !== next) {
      filledRef.current = next;
      e.preventDefault();
      e.stopPropagation();
      fillRaw(next);
    }
  };

  const toggleFull = useCallback(() => (full ? exit() : enter()), [full, enter, exit]);
  const toReference = () => {
    if (full) exit();
    document.getElementById("reference")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  useInertBackground(rootRef, full);
  const rawBytes = utf8.encode(raw).length;
  const locked = busy || scripting;

  return (
    <section
      ref={rootRef}
      id="room"
      aria-labelledby="room-title"
      role={full ? "dialog" : undefined}
      aria-modal={full ? true : undefined}
      onKeyDown={(e) => { if (full && !e.defaultPrevented && rootRef.current?.contains(e.target as Node)) trapTab(e, rootRef.current); }}
      style={full && height ? { height } : undefined}
      className={cn(
        "flex flex-col bg-term text-term-ink",
        full ? "fixed inset-0 z-40 h-[100dvh]" : "lg:h-[calc(100dvh-4rem)] lg:min-h-[620px]",
      )}
    >
      <a href="#line-builder" className={cn("sr-only rounded-md bg-term-ghost px-3 py-2 font-sans text-[14px] font-semibold text-term focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50", FOCUS)}>Skip to the line builder</a>
      <div className="border-b border-term-line px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <GhostMark eye="var(--term)" className="h-[22px] w-[19px] shrink-0 text-term-ghost" />
          <h1 id="room-title" className="m-0 shrink-0 font-sans text-[15px] font-semibold">Radio room</h1>
          <p className="m-0 min-w-0 flex-1 font-sans text-[13px] max-sm:hidden">
            <span className={cn("block truncate", TONE_TEXT[state.tone])}>{state.text}</span>
          </p>
          <div className="ml-auto flex shrink-0 flex-nowrap items-center gap-1.5 max-sm:ml-0 max-sm:w-full sm:gap-2">
            <DemoInfo noKey={noKey} />
            <button type="button" onClick={() => { if (!locked) void key("HELP"); }} aria-disabled={locked} aria-label="Help" title="List the templates with examples" className={BTN}>
              <HelpCircle className="size-4 lg:size-3.5" aria-hidden="true" /><span className={ICON_LABEL} aria-hidden="true">Help</span>
            </button>
            {sound.on && (
              <button type="button" onClick={sound.toggleFull} aria-pressed={sound.full} aria-label="Full reply sound" title="Off: a short burst of each reply. On: the whole reply, up to 8.5 s at 256 bytes." className={cn(BTN, sound.full && "border-term-ghost/60 text-term-ghost")}>
                <Waves className="size-4 lg:size-3.5" aria-hidden="true" /><span className={ICON_LABEL} aria-hidden="true">Full reply</span>
              </button>
            )}
            <button ref={soundBtnRef} type="button" onClick={sound.toggle} aria-pressed={sound.on} aria-label="Sound" title="Modem sound for each reply. Off until you turn it on." className={cn(BTN, sound.on && "border-term-ghost/60 text-term-ghost")}>
              {sound.on ? <Volume2 className="size-4 lg:size-3.5" aria-hidden="true" /> : <VolumeX className="size-4 lg:size-3.5" aria-hidden="true" />}
              <span className={ICON_LABEL} aria-hidden="true">Sound</span>
            </button>
            <button type="button" onClick={toReference} aria-label="Line formats" title="Jump to the line formats and keys" className={cn(BTN, "max-sm:hidden")}>
              <ArrowDown className="size-4 lg:size-3.5" aria-hidden="true" /><span className={ICON_LABEL} aria-hidden="true">Line formats</span>
            </button>
            <button
              ref={fullBtnRef}
              type="button"
              onClick={toggleFull}
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-md bg-term-ghost max-sm:ml-auto px-3.5 font-sans text-[14px] font-semibold whitespace-nowrap text-term transition-[filter] hover:brightness-110 lg:min-h-9", FOCUS, "focus-visible:ring-offset-2 focus-visible:ring-offset-term")}
            >
              {full ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
              {full ? <>Exit<span className="max-sm:hidden"> full screen (Esc)</span></> : <><span className="sm:hidden">Full screen</span><span className="max-sm:hidden">Enter the radio room full screen</span></>}
            </button>
          </div>
        </div>
        <p aria-hidden="true" className={cn("m-0 mt-1 truncate font-sans text-[13px] sm:hidden", TONE_TEXT[state.tone])}>{state.text}</p>
      </div>

      <MissionStrip progress={progress} onLoad={loadGuided} scripting={scripting} disabled={busy} onScript={() => void playScript()} />

      <div className="grid min-h-0 flex-1 max-lg:overflow-y-auto lg:grid-cols-[19rem_minmax(0,1fr)_16rem] xl:grid-cols-[22rem_minmax(0,1fr)_18rem]">
        <section id="line-builder" tabIndex={-1} aria-label="Line builder" className="outline-none min-h-0 overflow-y-auto border-b border-term-line px-4 py-4 sm:px-5 lg:border-r lg:border-b-0">
          <Composer locked={locked} onKey={(l) => void key(l)} posNote={posNote(posReply)} />
          <details className="group mt-5 border-t border-term-line pt-3">
            <summary className={cn("flex min-h-11 cursor-pointer list-none items-center rounded-md font-sans text-[13px] font-medium text-term-ink [&::-webkit-details-marker]:hidden", FOCUS)}>
              <span aria-hidden="true" className="mr-2 font-mono text-term-dim group-open:hidden">+</span>
              <span aria-hidden="true" className="mr-2 hidden font-mono text-term-dim group-open:inline">-</span>
              Example lines: radiograms, languages, mistakes
            </summary>
            <div className="mt-2">
              <ConsoleChips onPick={fillRaw} />
            </div>
          </details>
        </section>

        <div ref={logBoxRef} className="flex min-h-0 flex-col">
          <div
            ref={logRef}
            role="log"
            aria-live="off"
            aria-label="Link log"
            tabIndex={0}
            className={cn("h-[46dvh] min-h-[260px] flex-1 overflow-y-auto px-4 py-4 font-mono text-[13.5px] leading-[1.7] break-words sm:px-6 sm:text-sm lg:h-auto lg:min-h-0", FOCUS, "focus-visible:ring-inset")}
          >
            {lines.map((l) => <Row key={l.id} kind={l.kind} text={l.text} />)}
          </div>
          <p className="sr-only" role="status" aria-live="polite">{announce}</p>

          {meaning && !desktop && meaning.m.tone !== "lost" && (
            <p aria-hidden="true" className="mx-3 mb-2 font-sans text-[13.5px] leading-snug text-term-ink sm:mx-5"><b className="font-semibold">{meaning.m.title}</b> <span className="text-term-ink/80">{meaning.m.body}</span></p>
          )}
          {guide && (
            <div className="mx-3 mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-xl border border-term-ghost/15 bg-term-ghost/[0.06] px-3 py-2.5 sm:mx-5">
              <GhostMark key={guide.scared} eye="var(--term)" className={cn("h-[26px] w-[22px] text-term-ghost", guide.scared > 0 && "motion-safe:animate-scared")} />
              <p className="m-0 min-w-0 flex-1 basis-[calc(100%-34px)] font-sans text-[13.5px] leading-snug text-term-ink/90 sm:basis-0">{guide.quip}</p>
              {guide.line && (
                <button type="button" onClick={() => fillRaw(guide.line ?? "")} className={cn("min-h-11 w-full rounded-md bg-term-ghost px-3 py-2 text-left font-mono text-[12.5px] font-semibold [overflow-wrap:anywhere] text-term transition-[filter] hover:brightness-110 sm:w-auto sm:max-w-[60%]", FOCUS)}>
                  Use {guide.line}
                </button>
              )}
            </div>
          )}

          <form onSubmit={onRawSubmit} autoComplete="off" className="mx-3 mb-4 sm:mx-5">
            <label htmlFor="raw-line" className="mb-1.5 block font-sans text-[13px] font-medium text-term-dim">Or type the whole line. Tab fills the ghost's line.</label>
            <div className="flex items-center gap-2.5 rounded-xl border border-term-line bg-term-2 py-1.5 pr-1.5 pl-4 transition-colors focus-within:border-term-ghost">
              <span aria-hidden="true" className="font-mono text-term-dim">&gt;</span>
              <input
                id="raw-line"
                ref={rawRef}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                onKeyDown={onRawKey}
                readOnly={locked}
                aria-busy={busy}
                aria-describedby="raw-hint"
                type="text"
                maxLength={300}
                spellCheck={false}
                autoCapitalize="off"
                enterKeyHint="send"
                placeholder="WX:97035, or HELP"
                className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-2 font-mono focus-visible:ring-2 focus-visible:ring-term-ghost text-[16px] text-term-ink outline-none placeholder:font-sans placeholder:text-[13.5px] placeholder:text-term-dim read-only:opacity-60 sm:text-[15px]"
              />
              <button type="submit" aria-disabled={locked} className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-4 font-sans text-sm font-semibold transition-colors aria-disabled:opacity-50 lg:h-9", FOCUS, raw.trim() && !locked ? "bg-term-ink text-term hover:bg-term-ink/90" : "bg-term-line text-term-ink hover:bg-term-line/80")}>
                Send
              </button>
            </div>
            <p id="raw-hint" className={cn("mt-1.5 mb-0 font-sans text-xs", rawBytes > budget ? "text-term-warn" : "text-term-dim")}>
              {rawBytes > budget ? `This line is ${rawBytes} bytes. It takes ${airSeconds(rawBytes).toFixed(0)} s on air and fades more often. Shorten it if you can.` : "Up and Down recall earlier lines. HELP, CLEAR and HISTORY stay in your browser."}
            </p>
          </form>
        </div>

        <DemoRail meaning={meaning} checks={checks} wide={desktop} bytes={bytes} settled={settled} budget={budget} link={link} callsign={callsign} airMs={airMs} />
      </div>

      <SoundConsent open={sound.asking} onOpenChange={sound.setAsking} onConfirm={sound.confirm} returnFocus={() => soundBtnRef.current?.focus()} />
    </section>
  );
}
