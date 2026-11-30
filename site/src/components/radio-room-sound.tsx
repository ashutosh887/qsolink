// Opt-in Bell 103 sound for the radio room: the hook that owns the audio context, and the consent panel that asks before anything plays.
import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { GhostMark } from "@/components/ghost-mark";
import { play, type Playback } from "@/lib/bell103";

export function useSound() {
  const [on, setOn] = useState(false);
  const [full, setFull] = useState(false); // false: a short burst of each reply; true: the whole reply
  const [asking, setAsking] = useState(false);
  const onRef = useRef(false);
  const fullRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const playRef = useRef<Playback | null>(null);

  const stop = useCallback(() => {
    playRef.current?.stop();
    playRef.current = null;
  }, []);
  // The context is created on a user gesture, only after the operator turned Sound on.
  const context = useCallback((): AudioContext | null => {
    if (!onRef.current) return null;
    ctxRef.current ??= new AudioContext();
    if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    return ctxRef.current;
  }, []);
  const burst = useCallback((reply: string) => {
    const c = context();
    if (!c || !reply) return;
    stop();
    playRef.current = play(c, reply, { pair: "answer", short: !fullRef.current });
  }, [context, stop]);

  // Turning sound on asks first. Turning it off does not.
  const toggle = useCallback(() => {
    if (onRef.current) { onRef.current = false; setOn(false); stop(); return; }
    setAsking(true);
  }, [stop]);
  const confirm = useCallback(() => {
    onRef.current = true;
    setOn(true);
    context();
  }, [context]);
  const toggleFull = useCallback(() => {
    fullRef.current = !fullRef.current;
    setFull(fullRef.current);
  }, []);

  useEffect(() => () => {
    playRef.current?.stop();
    void ctxRef.current?.close();
    ctxRef.current = null;
  }, []);

  return { on, full, asking, setAsking, toggle, confirm, toggleFull, burst, stop };
}

const SPEC = [
  ["Standard", "Bell 103 modem tones"],
  ["Tones", "2025 Hz and 2225 Hz"],
  ["Speed", "300 baud, as on the link"],
  ["Plays", "One burst per reply"],
] as const;

const OPTION = "inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 font-sans text-[15px] font-semibold transition-[filter,background-color] focus-visible:ring-2 focus-visible:ring-term-ghost focus-visible:ring-offset-2 focus-visible:ring-offset-term focus-visible:outline-none sm:w-auto";

export function SoundConsent({ open, onOpenChange, onConfirm, returnFocus }: { open: boolean; onOpenChange: (o: boolean) => void; onConfirm: () => void; returnFocus: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="gap-5 rounded-2xl border-term-line bg-term p-5 text-term-ink shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8)] sm:max-w-md sm:p-6"
        onCloseAutoFocus={(e) => { e.preventDefault(); returnFocus(); }}
      >
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-term-ghost/10 text-term-ghost"><GhostMark eye="var(--term)" className="h-[24px] w-[21px]" /></span>
          <div className="min-w-0">
            <DialogTitle className="m-0 font-sans text-[17px] leading-tight font-semibold">Turn on modem sound?</DialogTitle>
            <p className="m-0 mt-0.5 font-sans text-[13px] text-term-dim">Off until you say yes. Off again whenever you like.</p>
          </div>
        </div>
        <DialogDescription className="m-0 font-sans text-[14.5px] leading-relaxed text-term-ink/90">
          When a reply arrives, the page plays what that reply would sound like on the air. It is short by default. Full reply plays all of it, up to 8.5 seconds at 256 bytes. Keep the volume low.
        </DialogDescription>
        <dl className="m-0 grid gap-px overflow-hidden rounded-lg border border-term-line bg-term-line font-mono text-[12.5px]">
          {SPEC.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 bg-term-2 px-3.5 py-2">
              <dt className="font-sans text-term-dim">{k}</dt>
              <dd className="m-0 text-right text-term-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <DialogClose asChild><button type="button" className={`${OPTION} border border-term-line bg-term-2 text-term-ink hover:bg-term-line`}>Keep silent</button></DialogClose>
          <DialogClose asChild>
            <button type="button" onClick={onConfirm} className={`${OPTION} bg-term-ghost text-term hover:brightness-110`}>
              <Volume2 className="mr-2 size-4" aria-hidden="true" />
              Turn sound on
            </button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
